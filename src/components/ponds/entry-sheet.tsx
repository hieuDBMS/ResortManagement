"use client";

import { useState, type ReactNode } from "react";

import type { FormState } from "@/app/(manager)/finance/actions";
import { saveEntry } from "@/app/(manager)/fish/ponds/actions";
import {
  errorProps,
  Field,
  FormFooter,
  FormMessage,
  MoneyInput,
  NativeSelect,
  PriceInput,
  SaveButton,
  SlowNote,
} from "@/components/finance/fields";
import { RecordSheet } from "@/components/finance/record-sheet";
import { useSubmit } from "@/components/finance/use-submit";
import { StatusBadge } from "@/components/manager/status-badge";
import { Hint, Names, NumberInput, Offers } from "@/components/ponds/fields";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { CropState } from "@/lib/ponds/crop";
import { ENTRY_UNITS, readNumber } from "@/lib/ponds/forms";
import { gramsText, itemsUsed, KIND_NAMES, lastOf } from "@/lib/ponds/log";
import { COSTS, offersFor, stepOf } from "@/lib/ponds/steps";
import type {
  Crop,
  Entry,
  EntryKind,
  LotSale,
  Measure,
  Pond,
} from "@/lib/ponds/types";
import {
  formatReading,
  levelOf,
  MEASURES,
  MEASURE_ORDER,
} from "@/lib/ponds/water";
import { formatDate, formatVND } from "@/lib/format";
import { formatKg } from "@/lib/fish/kg";
import { newRequestId } from "@/lib/request-id";

/** What a tap asks for: a new entry of a kind, or one that is there already. */
export type EntryRequest = { kind: EntryKind; step?: string; entry?: Entry };

export type EntryContext = {
  crop: Crop;
  pond: Pond;
  isFirst: boolean;
  entries: Entry[];
  /** Lots of the weighing book that belong to no crop yet. */
  lots: LotSale[];
  today: string;
  feed: CropState["feed"];
  /** What the fish should weigh by now. */
  grams: number | null;
  withdrawal: CropState["withdrawal"];
};

const HOW: Record<EntryKind, string> = {
  prepare: "Việc làm trước khi thả giống.",
  feed: "Mỗi bữa một dòng, hoặc cộng cả ngày.",
  medicine: "Thuốc, vitamin, men trộn vào thức ăn.",
  treatment: "Vôi, dolomite, thay nước, men vi sinh.",
  water: "Đo được số nào ghi số đó.",
  loss: "Đếm số con vớt được.",
  sample: "Chài vài chỗ trong ao, đếm rồi cân cả mẻ.",
  rain: "Để nhắc rải vôi bờ và đo lại pH.",
  harvest: "Chọn đợt trong Sổ cân cá, hoặc tự nhập số kg.",
  cost: "Tiền điện, công, dầu. Chỉ dùng để tính giá thành.",
  note: "Điều cần nhớ về ao này.",
};

/** Only the day counts for these. */
const WITHOUT_TIME: EntryKind[] = ["prepare", "cost", "harvest", "note"];

const NOTE_HINT: Partial<Record<EntryKind, string>> = {
  loss: "Dấu hiệu: nổi đầu, mang nâu, lở loét...",
  feed: "Cá ăn mạnh hay bỏ mồi",
  rain: "Mưa bao lâu, nước có váng vàng không",
};

const nowAtPond = () =>
  new Date().toLocaleTimeString("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
  });

type Values = {
  item: string;
  step?: string;
  amount: string;
  unit: string;
  price: number | null;
  fish: string;
  lot: string;
  day: string;
};

function startOf(
  { kind, step, entry }: EntryRequest,
  context: EntryContext,
): Values {
  const { entries, today, lots, pond } = context;
  if (entry) {
    return {
      item: entry.item ?? "",
      step: entry.step,
      amount: entry.amount === undefined ? "" : formatReading(entry.amount),
      unit: entry.unit ?? "kg",
      price: entry.unit_price ?? null,
      fish:
        entry.fish_count === undefined ? "" : formatReading(entry.fish_count),
      lot: entry.lot_id ?? "",
      day: entry.day,
    };
  }
  const values: Values = {
    item: "",
    amount: "",
    unit: kind === "medicine" ? "g" : "kg",
    price: null,
    fish: "",
    lot: "",
    day: today,
  };
  if (kind === "feed") {
    const last = lastOf(entries, "feed");
    return {
      ...values,
      item: last?.item ?? "",
      price: last?.unit_price ?? null,
    };
  }
  if (kind === "harvest") {
    // The one that came out of this pond, by the name written on it.
    const lot = lots.find(
      ({ pond: from }) =>
        from?.trim().toLowerCase() === pond.name.toLowerCase(),
    );
    return lot ? { ...values, lot: lot.id, day: lot.day } : values;
  }
  return step ? { ...values, ...offered(step, kind, context) } : values;
}

/** An offer with its amount and the price that was paid the last time. */
function offered(
  step: string,
  kind: EntryKind,
  { pond, isFirst, feed, entries }: EntryContext,
  item?: string,
): Partial<Values> {
  const offer = offersFor(kind, pond, {
    isFirst,
    feedKg: feed.advice?.kg ?? null,
  }).find((one) => one.step === step && (!item || one.item === item));
  if (!offer) return {};
  return {
    item: offer.item,
    step: offer.step,
    amount: offer.amount === undefined ? "" : formatReading(offer.amount),
    unit: offer.unit ?? "kg",
    price: lastOf(entries, kind, offer.item)?.unit_price ?? null,
  };
}

/** One row of the log (FR-N04). Mount it to open it. */
export function EntrySheet({
  request,
  context,
  onClose,
  onDone,
}: {
  request: EntryRequest;
  context: EntryContext;
  onClose: () => void;
  onDone: (state: FormState) => void;
}) {
  const { kind, entry } = request;
  const { crop, pond, today } = context;
  const [requestId] = useState(newRequestId);
  const [values, setValues] = useState(() => startOf(request, context));
  const { state, pending, onSubmit, errors } = useSubmit(saveEntry, onDone);
  const set = (patch: Partial<Values>) =>
    setValues((before) => ({ ...before, ...patch }));

  const amount = kind === "cost" ? 1 : readNumber(values.amount);
  const money =
    kind !== "sample" && !values.lot && amount && values.price
      ? Math.round(amount * values.price)
      : null;
  const parts = { values, set, errors, context, entry };

  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title={entry ? `Sửa: ${KIND_NAMES[kind]}` : KIND_NAMES[kind]}
      description={`${pond.name}. ${HOW[kind]}`}
    >
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex flex-1 flex-col px-4"
      >
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="crop_id" value={crop.id} />
        {entry ? (
          <>
            <input type="hidden" name="id" value={entry.id} />
            <input type="hidden" name="updated_at" value={entry.updated_at} />
          </>
        ) : (
          <input type="hidden" name="request_id" value={requestId} />
        )}

        <div className="flex-1 space-y-4 pb-4">
          {kind === "feed" ? <Feed {...parts} /> : null}
          {kind === "water" ? <Water entry={entry} errors={errors} /> : null}
          {["treatment", "medicine", "prepare"].includes(kind) ? (
            <Treatment kind={kind} {...parts} />
          ) : null}
          {kind === "loss" ? <Fish {...parts} label="Số con chết" /> : null}
          {kind === "sample" ? <Sample {...parts} /> : null}
          {kind === "harvest" ? <Harvest {...parts} /> : null}
          {kind === "cost" ? <Cost {...parts} /> : null}

          <div className="grid grid-cols-2 gap-3">
            <Field id="day" label="Ngày" error={errors.day}>
              <Input
                id="day"
                name="day"
                type="date"
                required
                max={today}
                min={crop.started_on}
                value={values.day}
                onChange={(event) => set({ day: event.target.value })}
                {...errorProps("day", errors.day)}
              />
            </Field>
            {WITHOUT_TIME.includes(kind) ? null : (
              <Field id="at" label="Giờ">
                <Input
                  id="at"
                  name="at"
                  type="time"
                  defaultValue={entry ? entry.at : nowAtPond()}
                />
              </Field>
            )}
          </div>
          <Field id="note" label="Ghi chú" error={errors.note}>
            <Textarea
              id="note"
              name="note"
              maxLength={1000}
              defaultValue={entry?.note}
              placeholder={NOTE_HINT[kind]}
              {...errorProps("note", errors.note)}
            />
          </Field>
        </div>

        <FormFooter>
          <FormMessage message={state.message ?? errors.form} />
          <SlowNote pending={pending} />
          <SaveButton pending={pending} amount={money}>
            {entry ? "Lưu thay đổi" : "Ghi nhật ký"}
          </SaveButton>
        </FormFooter>
      </form>
    </RecordSheet>
  );
}

type PartProps = {
  values: Values;
  set: (patch: Partial<Values>) => void;
  errors: Record<string, string | undefined>;
  context: EntryContext;
  entry?: Entry;
};

function ItemField({
  label,
  placeholder,
  names,
  values,
  errors,
  onChange,
}: Pick<PartProps, "values" | "errors"> & {
  label: string;
  placeholder?: string;
  names: string[];
  onChange: (item: string) => void;
}) {
  return (
    <Field id="item" label={label} error={errors.item}>
      <Input
        id="item"
        name="item"
        list="pond-items"
        autoComplete="off"
        maxLength={120}
        placeholder={placeholder}
        value={values.item}
        onChange={(event) => onChange(event.target.value)}
        {...errorProps("item", errors.item)}
      />
      <Names id="pond-items" names={names} />
    </Field>
  );
}

function PriceField({
  label,
  values,
  set,
  errors,
  hint,
}: Pick<PartProps, "values" | "set" | "errors"> & {
  label: string;
  hint?: ReactNode;
}) {
  return (
    <Field id="unit_price" label={label} error={errors.unit_price}>
      <PriceInput
        id="unit_price"
        placeholder="Chưa có"
        value={values.price}
        onValueChange={(price) => set({ price })}
        {...errorProps("unit_price", errors.unit_price)}
      />
      <input type="hidden" name="unit_price" value={values.price ?? ""} />
      {hint ? <Hint>{hint}</Hint> : null}
    </Field>
  );
}

function AmountField({
  label,
  unit,
  values,
  set,
  errors,
}: Pick<PartProps, "values" | "set" | "errors"> & {
  label: string;
  unit?: string;
}) {
  return (
    <Field id="amount" label={label} error={errors.amount}>
      <NumberInput
        id="amount"
        name="amount"
        unit={unit}
        value={values.amount}
        onChange={(event) => set({ amount: event.target.value })}
        {...errorProps("amount", errors.amount)}
      />
    </Field>
  );
}

function Feed({ values, set, errors, context, entry }: PartProps) {
  const { entries, feed, today } = context;
  const names = itemsUsed(entries, "feed");
  const left =
    !entry && feed.advice && values.day === today
      ? Math.round((feed.advice.kg - feed.today) * 10) / 10
      : 0;
  const pick = (item: string) =>
    set({ item, price: lastOf(entries, "feed", item)?.unit_price ?? null });
  return (
    <>
      <div className="space-y-3">
        <ItemField
          label="Thức ăn"
          placeholder="Ví dụ: Cám viên 30% đạm"
          names={names}
          values={values}
          errors={errors}
          onChange={(item) =>
            names.includes(item) ? pick(item) : set({ item })
          }
        />
        {names.length > 1 ? (
          <Offers
            label="Thức ăn đã dùng"
            options={names
              .slice(0, 4)
              .map((name) => ({ value: name, label: name }))}
            value={values.item}
            onPick={pick}
          />
        ) : null}
      </div>
      <div className="space-y-3">
        <AmountField
          label="Số kg"
          unit="kg"
          values={values}
          set={set}
          errors={errors}
        />
        {left > 0 ? (
          <Offers
            label="Theo cỡ cá hôm nay"
            options={[
              ...(feed.today === 0 && feed.advice!.meals > 1
                ? [
                    {
                      value: formatReading(
                        Math.round((left / feed.advice!.meals) * 10) / 10,
                      ),
                      label: "Một bữa",
                    },
                  ]
                : []),
              {
                value: formatReading(left),
                label: feed.today > 0 ? "Phần còn lại" : "Cả ngày",
              },
            ].map(({ value, label }) => ({
              value,
              label: `${label} ${value} kg`,
            }))}
            value={values.amount}
            onPick={(amount) => set({ amount })}
          />
        ) : null}
      </div>
      <PriceField
        label="Giá 1 kg"
        values={values}
        set={set}
        errors={errors}
        hint="Giá bao chia cho số kg trong bao. Có giá thì tính được giá thành."
      />
    </>
  );
}

function Water({ entry, errors }: Pick<PartProps, "entry" | "errors">) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-4">
      {MEASURE_ORDER.map((measure) => (
        <MeasureField
          key={measure}
          measure={measure}
          saved={entry?.[measure]}
          error={errors[measure]}
        />
      ))}
    </div>
  );
}

/** Says at once whether a reading is good, before it is even saved. */
function MeasureField({
  measure,
  saved,
  error,
}: {
  measure: Measure;
  saved?: number;
  error?: string;
}) {
  const [typed, setTyped] = useState(
    saved === undefined ? "" : formatReading(saved),
  );
  const { name, unit, good, max } = MEASURES[measure];
  const value = readNumber(typed);
  return (
    <Field id={measure} label={name} error={error}>
      <NumberInput
        id={measure}
        name={measure}
        unit={unit || undefined}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        {...errorProps(measure, error)}
      />
      <div className="flex h-6 items-center text-xs text-muted-foreground">
        {value !== null && value <= max ? (
          <StatusBadge {...levelOf(measure, value)} />
        ) : (
          <span className="truncate">Tốt: {good}</span>
        )}
      </div>
    </Field>
  );
}

function Treatment({
  kind,
  values,
  set,
  errors,
  context,
  entry,
}: PartProps & { kind: EntryKind }) {
  const { entries, pond, isFirst, feed } = context;
  const offers = offersFor(kind, pond, {
    isFirst,
    feedKg: feed.advice?.kg ?? null,
  });
  const names = [
    ...new Set([...itemsUsed(entries, kind), ...offers.map((o) => o.item)]),
  ];
  return (
    <>
      <div className="space-y-3">
        <Offers
          label="Chọn nhanh"
          options={offers.map(({ item }) => ({ value: item, label: item }))}
          value={values.item}
          onPick={(item) => {
            const { step } = offers.find((offer) => offer.item === item)!;
            set(offered(step, kind, context, item));
          }}
        />
        <ItemField
          label={kind === "medicine" ? "Tên thuốc" : "Việc đã làm"}
          names={names}
          values={values}
          errors={errors}
          onChange={(item) =>
            set({
              item,
              // A step of the preparation stays the same in other words.
              step:
                kind === "prepare" && item
                  ? values.step
                  : offers.find((offer) => item.startsWith(offer.item))?.step,
            })
          }
        />
        <input
          type="hidden"
          name="step"
          value={stepOf(kind, values.item, values.step) ?? ""}
        />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
        <AmountField
          label="Số lượng"
          values={values}
          set={set}
          errors={errors}
        />
        <Field id="unit" label="Đơn vị">
          <NativeSelect
            id="unit"
            name="unit"
            value={values.unit}
            onChange={(event) => set({ unit: event.target.value })}
            options={ENTRY_UNITS.map((unit) => ({ value: unit, label: unit }))}
          />
        </Field>
      </div>
      {values.unit === "%" ? null : (
        <PriceField
          label={`Giá 1 ${values.unit}`}
          values={values}
          set={set}
          errors={errors}
        />
      )}
      {kind === "medicine" ? (
        <Field
          id="withdrawal_days"
          label="Ngưng trước khi bán"
          error={errors.withdrawal_days}
        >
          <NumberInput
            id="withdrawal_days"
            name="withdrawal_days"
            unit="ngày"
            defaultValue={entry?.withdrawal_days}
            {...errorProps("withdrawal_days", errors.withdrawal_days)}
          />
          <Hint>
            Số ngày ghi trên nhãn thuốc. App sẽ nhắc chưa bán được trong thời
            gian này.
          </Hint>
        </Field>
      ) : null}
    </>
  );
}

const Fish = ({
  label,
  values,
  set,
  errors,
}: PartProps & { label: string }) => (
  <Field id="fish_count" label={label} error={errors.fish_count}>
    <NumberInput
      id="fish_count"
      name="fish_count"
      unit="con"
      inputMode="numeric"
      value={values.fish}
      onChange={(event) => set({ fish: event.target.value })}
      {...errorProps("fish_count", errors.fish_count)}
    />
  </Field>
);

function Sample(props: PartProps) {
  const { values, set, errors, context } = props;
  const fish = readNumber(values.fish);
  const kg = readNumber(values.amount);
  const grams = fish && kg ? (kg * 1000) / fish : null;
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Fish {...props} label="Số con" />
        <AmountField
          label="Cả mẻ nặng"
          unit="kg"
          values={values}
          set={set}
          errors={errors}
        />
      </div>
      <p
        role="status"
        className="flex min-h-11 items-center rounded-xl bg-muted px-3 py-2 text-sm"
      >
        {grams ? (
          <span>
            Mỗi con <strong>{gramsText(grams)}</strong>
            {context.grams && !props.entry
              ? `, ước tính trước là ${gramsText(context.grams)}`
              : ""}
          </span>
        ) : (
          <span className="text-muted-foreground">
            30–50 con là đủ chính xác.
          </span>
        )}
      </p>
    </>
  );
}

function Harvest({ values, set, errors, context, entry }: PartProps) {
  const { crop, today, withdrawal } = context;
  const lots = context.lots.filter(
    ({ id, day }) =>
      id === entry?.lot_id ||
      (day <= today && (!crop.stocked_on || day >= crop.stocked_on)),
  );
  const lot = lots.find(({ id }) => id === values.lot);
  return (
    <>
      {lots.length > 0 ? (
        <Field id="lot_id" label="Đợt cân" error={errors.lot_id}>
          <NativeSelect
            id="lot_id"
            name="lot_id"
            value={values.lot}
            onChange={(event) => {
              const chosen = lots.find(({ id }) => id === event.target.value);
              set({
                lot: event.target.value,
                day: chosen?.day ?? values.day,
              });
            }}
            options={[
              { value: "", label: "Không có trong sổ, tự nhập" },
              ...lots.map(({ id, label }) => ({ value: id, label })),
            ]}
          />
        </Field>
      ) : null}
      {values.lot ? (
        <p className="rounded-xl bg-muted px-3 py-2.5 text-sm tabular-nums">
          {lot
            ? `${formatKg(lot.kg)} kg, ${
                lot.money === null ? "chưa có giá" : formatVND(lot.money)
              }. Cân ngày ${formatDate(lot.day)}.`
            : "Đợt cân này đã xóa khỏi sổ."}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <AmountField
            label="Số kg bán"
            unit="kg"
            values={values}
            set={set}
            errors={errors}
          />
          <PriceField
            label="Giá 1 kg"
            values={values}
            set={set}
            errors={errors}
          />
        </div>
      )}
      {withdrawal && values.day < withdrawal.until ? (
        <Hint>
          Cá còn trong thời gian ngưng thuốc ({withdrawal.item}). Bán được từ{" "}
          {formatDate(withdrawal.until)}.
        </Hint>
      ) : null}
    </>
  );
}

function Cost({ values, set, errors, context }: PartProps) {
  const names = [...new Set([...itemsUsed(context.entries, "cost"), ...COSTS])];
  return (
    <>
      <div className="space-y-3">
        <Offers
          label="Chọn nhanh"
          options={names
            .slice(0, 5)
            .map((name) => ({ value: name, label: name }))}
          value={values.item}
          onPick={(item) => set({ item })}
        />
        <ItemField
          label="Khoản đã chi"
          names={names}
          values={values}
          errors={errors}
          onChange={(item) => set({ item })}
        />
      </div>
      <Field id="unit_price" label="Số tiền" error={errors.unit_price}>
        <MoneyInput
          id="unit_price"
          name="unit_price"
          value={values.price}
          onValueChange={(price) => set({ price })}
          {...errorProps("unit_price", errors.unit_price)}
        />
      </Field>
    </>
  );
}
