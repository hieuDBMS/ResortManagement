"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { saveItem } from "@/app/(manager)/inventory/actions";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { quantityInput } from "@/lib/inventory/stock";
import type { Item, ItemCategory } from "@/lib/inventory/types";
import { newRequestId } from "@/lib/request-id";

const COMMON_UNITS = [
  "cái",
  "chai",
  "lon",
  "gói",
  "hộp",
  "kg",
  "lít",
  "cuộn",
  "bộ",
  "đôi",
];

export type ItemDefaults = Partial<Item>;

/** Adds or changes an item of the catalogue (FR-I01). Mount it to open it. */
export function ItemEditor({
  catalogs: { categories },
  defaults,
  onClose,
  onDone,
  onSaved,
}: EditorProps<{ categories: ItemCategory[] }, ItemDefaults> & {
  /** Id of the saved item, e.g. to put a new one on the document. */
  onSaved?: (id: string) => void;
}) {
  const { state, pending, onSubmit, errors } = useSubmit(saveItem, (result) => {
    if (result.id) onSaved?.(result.id);
    onDone(result.message);
  });
  const [requestId] = useState(newRequestId);
  const [baseUnit, setBaseUnit] = useState(defaults.base_unit ?? "");
  const [units, setUnits] = useState(() =>
    (defaults.units ?? []).map((unit, key) => ({
      key,
      name: unit.name,
      // 0 for a unit that is still to be described.
      factor: unit.factor ? quantityInput(unit.factor) : "",
    })),
  );
  const change = (key: number, patch: { name?: string; factor?: string }) =>
    setUnits(
      units.map((unit) => (unit.key === key ? { ...unit, ...patch } : unit)),
    );

  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title={defaults.id ? "Sửa mặt hàng" : "Thêm mặt hàng"}
      description="Tồn kho luôn tính theo đơn vị gốc, là đơn vị nhỏ nhất khi xuất dùng."
    >
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex flex-1 flex-col gap-4 px-4"
      >
        <input type="hidden" name="id" value={defaults.id ?? ""} />
        <input type="hidden" name="request_id" value={requestId} />
        <input
          type="hidden"
          name="units"
          value={JSON.stringify(
            units.map(({ name, factor }) => ({ name, factor })),
          )}
        />

        <Field id="name" label="Tên mặt hàng" error={errors.name}>
          <Input
            id="name"
            name="name"
            defaultValue={defaults.name}
            placeholder="Ví dụ: Nước suối 500 ml"
            maxLength={200}
            autoComplete="off"
            {...errorProps("name", errors.name)}
          />
        </Field>
        <Field id="category_id" label="Nhóm hàng" error={errors.category_id}>
          <NativeSelect
            id="category_id"
            name="category_id"
            defaultValue={defaults.category_id ?? ""}
            placeholder="Chọn nhóm"
            options={categories
              .filter((c) => c.is_active || c.id === defaults.category_id)
              .map((c) => ({ value: c.id, label: c.name }))}
            {...errorProps("category_id", errors.category_id)}
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field id="base_unit" label="Đơn vị gốc" error={errors.base_unit}>
            <Input
              id="base_unit"
              name="base_unit"
              list="common-units"
              value={baseUnit}
              onChange={(event) => setBaseUnit(event.target.value)}
              placeholder="lon, kg, cái"
              maxLength={20}
              autoComplete="off"
              {...errorProps("base_unit", errors.base_unit)}
            />
            <datalist id="common-units">
              {COMMON_UNITS.map((unit) => (
                <option key={unit} value={unit} />
              ))}
            </datalist>
          </Field>
          <Field id="min_stock" label="Tồn tối thiểu" error={errors.min_stock}>
            <Input
              id="min_stock"
              name="min_stock"
              inputMode="decimal"
              autoComplete="off"
              className="text-right tabular-nums"
              defaultValue={
                defaults.min_stock ? quantityInput(defaults.min_stock) : ""
              }
              placeholder="0"
              {...errorProps("min_stock", errors.min_stock)}
            />
          </Field>
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium">Đơn vị mua</legend>
          <p className="text-xs text-muted-foreground">
            Để nhập theo thùng, két, bao mà không phải tự nhân.
          </p>
          {units.map((unit, index) => (
            <div key={unit.key} className="flex items-center gap-2">
              <span className="text-sm">1</span>
              <Input
                aria-label={`Tên đơn vị mua ${index + 1}`}
                placeholder="thùng"
                maxLength={20}
                autoComplete="off"
                value={unit.name}
                onChange={(event) =>
                  change(unit.key, { name: event.target.value })
                }
              />
              <span className="text-sm">=</span>
              <Input
                aria-label={`Số lượng quy đổi ${index + 1}`}
                placeholder="24"
                inputMode="decimal"
                autoComplete="off"
                className="w-20 shrink-0 text-right tabular-nums"
                value={unit.factor}
                onChange={(event) =>
                  change(unit.key, { factor: event.target.value })
                }
              />
              <span className="max-w-16 truncate text-sm text-muted-foreground">
                {baseUnit || "…"}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Xóa đơn vị mua ${index + 1}`}
                onClick={() =>
                  setUnits(units.filter((row) => row.key !== unit.key))
                }
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
          ))}
          {errors.units ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.units}
            </p>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setUnits([
                ...units,
                {
                  key: Math.max(-1, ...units.map((u) => u.key)) + 1,
                  name: "",
                  factor: "",
                },
              ])
            }
          >
            <Plus aria-hidden />
            Thêm đơn vị mua
          </Button>
        </fieldset>

        <CheckRow
          name="track_expiry"
          defaultChecked={defaults.track_expiry}
          label="Theo dõi hạn sử dụng"
          hint="Mỗi lần nhập phải ghi hạn. Hàng hết hạn trước được xuất trước."
        />

        <Field id="sku" label="Mã hàng" error={errors.sku}>
          <Input
            id="sku"
            name="sku"
            defaultValue={defaults.sku}
            placeholder="Để trống để tự đánh số"
            maxLength={40}
            autoComplete="off"
          />
        </Field>
        <Field id="note" label="Ghi chú">
          <Textarea
            id="note"
            name="note"
            rows={2}
            defaultValue={defaults.note ?? ""}
          />
        </Field>
        {defaults.id ? (
          <CheckRow
            name="inactive"
            defaultChecked={defaults.is_active === false}
            label="Ngừng dùng"
            hint="Không nhập thêm được. Hàng còn trong kho vẫn hiện và xuất được."
          />
        ) : null}

        <div aria-hidden className="-mt-4 flex-1" />
        <FormFooter>
          <FormMessage ok={state.ok} message={state.message} />
          <SlowNote pending={pending} />
          <Button type="submit" className="w-full" disabled={pending}>
            {pending
              ? "Đang lưu..."
              : defaults.id
                ? "Lưu thay đổi"
                : "Thêm mặt hàng"}
          </Button>
        </FormFooter>
      </form>
    </RecordSheet>
  );
}

/** A tick box with an explanation; the whole row can be tapped. */
export function CheckRow({
  name,
  label,
  hint,
  defaultChecked,
}: {
  name: string;
  label: string;
  hint: string;
  defaultChecked?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-checked:border-primary">
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        className="mt-0.5 size-4 shrink-0 accent-primary"
      />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}
