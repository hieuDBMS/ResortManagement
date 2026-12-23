"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

import {
  addCode,
  addHoliday,
  deleteHoliday,
  setCodeInUse,
} from "@/app/(manager)/attendance/actions";
import type { FormState } from "@/app/(manager)/finance/actions";
import { categoryName, TINT } from "@/components/attendance/parts";
import {
  errorProps,
  Field,
  FormMessage,
  NativeSelect,
} from "@/components/finance/fields";
import { RecordSheet } from "@/components/finance/record-sheet";
import { useSubmit } from "@/components/finance/use-submit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDays } from "@/lib/attendance/days";
import {
  CATEGORY,
  type AttendanceCode,
  type Holiday,
} from "@/lib/attendance/types";
import { WEEKDAY_NAMES, weekdayOf } from "@/lib/calendar";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const PARTS = [
  { value: "0", label: "0" },
  { value: "0.5", label: "0,5" },
  { value: "1", label: "1" },
];

/** Symbols and public holidays (FR-H02). */
export function SetupSheet({
  codes,
  holidays,
  year,
  canEdit,
  onClose,
}: {
  codes: AttendanceCode[];
  holidays: Holiday[];
  year: string;
  canEdit: boolean;
  onClose: () => void;
}) {
  const [result, setResult] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  // A new key empties the form after a save.
  const [added, setAdded] = useState(0);

  function run(action: () => Promise<FormState>) {
    startTransition(async () => {
      try {
        setResult(await action());
      } catch {
        setResult({ message: "Không kết nối được máy chủ. Hãy thử lại." });
      }
    });
  }
  const onAdded = (state: FormState) => {
    setResult(state);
    setAdded((n) => n + 1);
  };

  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Ký hiệu và ngày lễ"
      description="Cách tính của một ký hiệu không đổi được sau khi đã dùng để chấm công."
    >
      <div className="space-y-8 px-4 pb-6">
        <FormMessage ok={result.ok} message={result.message} />

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Ngày lễ năm {year}</h3>
          {holidays.length > 0 ? (
            <ul className="divide-y rounded-lg border text-sm">
              {holidays.map((holiday) => (
                <li
                  key={holiday.id}
                  className="flex min-h-11 items-center gap-3 py-1 pr-1 pl-3"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {holiday.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {WEEKDAY_NAMES[weekdayOf(holiday.day)]},{" "}
                      {formatDate(holiday.day)}
                    </span>
                  </span>
                  {canEdit ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={pending}
                      aria-label={`Xóa ngày lễ ${holiday.name} ${formatDate(holiday.day)}`}
                      onClick={() => run(() => deleteHoliday(holiday.id))}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Chưa có ngày lễ nào.
              {canEdit ? " Thêm để tính đúng công và tăng ca ngày lễ." : null}
            </p>
          )}
          {canEdit ? (
            <HolidayForm key={`h${added}`} year={year} onAdded={onAdded} />
          ) : null}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Ký hiệu chấm công</h3>
          <ul className="divide-y rounded-lg border text-sm">
            {codes.map((code) => (
              <li
                key={code.id}
                className={cn(
                  "flex items-center gap-3 px-3 py-2",
                  !code.is_active && "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "min-w-11 rounded px-1 py-0.5 text-center text-xs font-medium",
                    TINT[code.category],
                  )}
                >
                  {code.code}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{code.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {categoryName(code)} · {formatDays(code.work_days)} công ·
                    hưởng lương {formatDays(code.paid_days)}
                  </span>
                </span>
                {canEdit ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    aria-label={`${code.is_active ? "Ẩn" : "Dùng lại"} ký hiệu ${code.code}`}
                    onClick={() =>
                      run(() => setCodeInUse(code.id, !code.is_active))
                    }
                  >
                    {code.is_active ? "Ẩn" : "Dùng lại"}
                  </Button>
                ) : code.is_active ? null : (
                  <span className="shrink-0 text-xs">Đã ẩn</span>
                )}
              </li>
            ))}
          </ul>
          {canEdit ? <CodeForm key={`c${added}`} onAdded={onAdded} /> : null}
        </section>
      </div>
    </RecordSheet>
  );
}

function HolidayForm({
  year,
  onAdded,
}: {
  year: string;
  onAdded: (state: FormState) => void;
}) {
  const { state, pending, onSubmit, errors } = useSubmit(addHoliday, onAdded);
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field id="day" label="Ngày" error={errors.day}>
          <Input
            id="day"
            name="day"
            type="date"
            min={`${year}-01-01`}
            max={`${year}-12-31`}
            {...errorProps("day", errors.day)}
          />
        </Field>
        <Field id="holiday_name" label="Tên" error={errors.holiday_name}>
          <Input
            id="holiday_name"
            name="holiday_name"
            maxLength={100}
            placeholder="Ví dụ: Quốc khánh"
            {...errorProps("holiday_name", errors.holiday_name)}
          />
        </Field>
      </div>
      <FormMessage message={state.message && !state.ok ? state.message : ""} />
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Đang thêm..." : "Thêm ngày lễ"}
      </Button>
    </form>
  );
}

function CodeForm({ onAdded }: { onAdded: (state: FormState) => void }) {
  const { state, pending, onSubmit, errors } = useSubmit(addCode, onAdded);
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field id="code" label="Ký hiệu mới" error={errors.code}>
          <Input
            id="code"
            name="code"
            maxLength={6}
            autoComplete="off"
            placeholder="Ví dụ: TS"
            className="uppercase placeholder:normal-case"
            {...errorProps("code", errors.code)}
          />
        </Field>
        <Field id="name" label="Ý nghĩa" error={errors.name}>
          <Input
            id="name"
            name="name"
            maxLength={60}
            placeholder="Ví dụ: Thai sản"
            {...errorProps("name", errors.name)}
          />
        </Field>
      </div>
      <Field id="category" label="Nhóm" error={errors.category}>
        <NativeSelect
          id="category"
          name="category"
          options={Object.entries(CATEGORY).map(([value, { label }]) => ({
            value,
            label,
          }))}
          {...errorProps("category", errors.category)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="work_days" label="Số công" error={errors.work_days}>
          <NativeSelect
            id="work_days"
            name="work_days"
            defaultValue="1"
            options={PARTS}
            {...errorProps("work_days", errors.work_days)}
          />
        </Field>
        <Field
          id="paid_days"
          label="Số ngày hưởng lương"
          error={errors.paid_days}
        >
          <NativeSelect
            id="paid_days"
            name="paid_days"
            defaultValue="1"
            options={PARTS}
            {...errorProps("paid_days", errors.paid_days)}
          />
        </Field>
      </div>
      <FormMessage message={state.message && !state.ok ? state.message : ""} />
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Đang thêm..." : "Thêm ký hiệu"}
      </Button>
    </form>
  );
}
