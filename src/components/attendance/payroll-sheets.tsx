"use client";

import { useState, type FormEvent } from "react";

import { saveRules, saveSalaries } from "@/app/(manager)/attendance/actions";
import {
  errorProps,
  Field,
  FormFooter,
  FormMessage,
  MoneyInput,
  SlowNote,
} from "@/components/finance/fields";
import { RecordSheet } from "@/components/finance/record-sheet";
import { useSubmit } from "@/components/finance/use-submit";
import { FormSection } from "@/components/inventory/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDays } from "@/lib/attendance/days";
import { DEFAULT_DAYS_OFF, type Payroll } from "@/lib/attendance/payroll";
import {
  MAX_SALARY,
  readDecimal,
  type SalaryChange,
} from "@/lib/attendance/payroll-forms";
import type { PayrollRules } from "@/lib/attendance/types";
import { monthPeriod } from "@/lib/finance/period";
import { formatVND } from "@/lib/format";

type SheetProps = {
  payroll: Payroll;
  onClose: () => void;
  onDone: (message?: string) => void;
};

const mayClose = (changed: boolean) =>
  !changed ||
  window.confirm("Thay đổi chưa được lưu. Đóng và bỏ các thay đổi?");

const UNIT =
  "pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground";

/** Filled in for the first month; the manager can change them. */
const SUGGESTED: Omit<PayrollRules, "from_month"> = {
  days_off: DEFAULT_DAYS_OFF,
  hours_per_day: 8,
  ot_normal: 1.5,
  ot_rest_day: 2,
  ot_holiday: 3,
  unused_day_off_rate: 0,
};

/** Days off and what overtime is worth (FR-H11). */
export function RulesSheet({ payroll, onClose, onDone }: SheetProps) {
  const { state, pending, onSubmit, errors } = useSubmit(saveRules, (result) =>
    onDone(result.message),
  );
  const [changed, setChanged] = useState(false);
  const values = payroll.terms.rules ?? SUGGESTED;
  const label = monthPeriod(payroll.month).label.toLowerCase();

  const field = (
    name: Exclude<keyof PayrollRules, "from_month">,
    title: string,
    unit: string,
  ) => {
    const value = values[name];
    return (
      <Field id={name} label={title} error={errors[name]}>
        <div className="relative">
          <Input
            id={name}
            name={name}
            inputMode="decimal"
            autoComplete="off"
            className="pr-13 text-right tabular-nums"
            defaultValue={formatDays(value)}
            {...errorProps(name, errors[name])}
          />
          <span aria-hidden className={UNIT}>
            {unit}
          </span>
        </div>
      </Field>
    );
  };

  return (
    <RecordSheet
      open
      onOpenChange={(open) =>
        !open && !pending && mayClose(changed) && onClose()
      }
      title="Quy tắc tính lương"
      description={`Áp dụng từ ${label} cho đến lần đổi sau. Tháng trước đó và tháng đã chốt giữ nguyên.`}
    >
      <form
        onSubmit={onSubmit}
        onChange={() => setChanged(true)}
        noValidate
        className="flex flex-1 flex-col gap-4 px-4"
      >
        <input type="hidden" name="month" value={payroll.month} />
        <FormSection
          title="Ngày nghỉ"
          hint="Nhân viên tự chọn ngày. Ngày nghỉ không tính lương: làm đủ tháng thì nhận đủ lương cứng. Nghỉ quá số ngày này thì được nhắc là nghỉ quá mức."
        >
          {field("days_off", "Được nghỉ mỗi tháng", "ngày")}
          {field(
            "unused_day_off_rate",
            "Trả thêm cho mỗi ngày nghỉ không dùng",
            "lần",
          )}
          <p className="text-xs text-muted-foreground">
            Nhân với lương một ngày: 0 là không trả thêm, 1 là thêm đúng một
            ngày lương.
          </p>
        </FormSection>
        <FormSection
          title="Hệ số tăng ca"
          hint="Nhân với lương cơ bản của một giờ. Ví dụ 1,5 là gấp rưỡi."
        >
          <div className="grid grid-cols-2 gap-4">
            {field("ot_normal", "Ngày thường", "lần")}
            {field("ot_rest_day", "Ngày nghỉ", "lần")}
            {field("ot_holiday", "Ngày lễ", "lần")}
            {field("hours_per_day", "Một ngày làm", "giờ")}
          </div>
        </FormSection>
        <p className="text-sm text-muted-foreground">
          Lương một ngày = lương cứng chia cho số ngày của tháng ({payroll.days}{" "}
          ngày trong {label}).
        </p>
        <div aria-hidden className="-mt-4 flex-1" />
        <FormFooter>
          <FormMessage ok={state.ok} message={state.message} />
          <SlowNote pending={pending} />
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Đang lưu..." : "Lưu quy tắc"}
          </Button>
        </FormFooter>
      </form>
    </RecordSheet>
  );
}

type Typed = { salary: number | null; off: string };

/** The salary of everybody in one list, saved together (FR-H12). */
export function SalarySheet({ payroll, onClose, onDone }: SheetProps) {
  const people = payroll.groups.flatMap((group) =>
    group.rows.map((row) => row.person),
  );
  const savedOf = (person: string): Typed => {
    const pay = payroll.terms.pay[person];
    const off = pay?.days_off ?? null;
    return {
      salary: pay?.salary ?? null,
      off: off === null ? "" : formatDays(off),
    };
  };
  const [typed, setTyped] = useState<Record<string, Typed>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const valueOf = (person: string) => typed[person] ?? savedOf(person);

  const changed = people.flatMap(({ id }) => {
    const now = valueOf(id);
    const saved = savedOf(id);
    return now.salary !== saved.salary || now.off !== saved.off
      ? [{ id, ...now }]
      : [];
  });
  const total = people.reduce(
    (sum, { id }) => sum + (valueOf(id).salary ?? 0),
    0,
  );
  const change = (person: string, next: Partial<Typed>) =>
    setTyped((all) => ({
      ...all,
      [person]: { ...(all[person] ?? savedOf(person)), ...next },
    }));

  const { state, pending, onSubmit } = useSubmit(
    () =>
      saveSalaries(
        payroll.month,
        changed.map(({ id, salary, off }): SalaryChange => ({
          employee_id: id,
          monthly_salary: salary!,
          days_off: off.trim() ? readDecimal(off, 1) : null,
        })),
      ),
    (result) => onDone(result.message),
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    const wrong: Record<string, string> = {};
    for (const { id, salary, off } of changed) {
      const days = off.trim() ? readDecimal(off, 1) : 0;
      if (salary === null) wrong[id] = "Nhập lương cứng.";
      else if (salary > MAX_SALARY) wrong[id] = "Mức lương quá lớn.";
      else if (days === null || days > 31) {
        wrong[id] = "Số ngày nghỉ từ 0 đến 31.";
      }
    }
    setErrors(wrong);
    if (Object.keys(wrong).length > 0) event.preventDefault();
    else onSubmit(event);
  }

  const usual = payroll.terms.rules?.days_off ?? DEFAULT_DAYS_OFF;
  return (
    <RecordSheet
      open
      wide
      onOpenChange={(open) =>
        !open && !pending && mayClose(changed.length > 0) && onClose()
      }
      title="Lương cứng"
      description={`Lương cả tháng của từng người, áp dụng từ ${monthPeriod(payroll.month).label.toLowerCase()} cho đến lần đổi sau.`}
    >
      <form
        onSubmit={submit}
        noValidate
        className="flex flex-1 flex-col gap-4 px-4"
      >
        <p className="text-sm text-muted-foreground">
          Ô bên phải là số ngày được nghỉ riêng của một người. Để trống thì theo
          mức chung
          {` (${formatDays(usual)} ngày/tháng)`}.
        </p>
        {payroll.groups.map((group) => (
          <FormSection
            key={group.id}
            title={group.name}
            hint={`${group.rows.length} người`}
          >
            <ul className="space-y-3">
              {group.rows.map(({ person }) => {
                const value = valueOf(person.id);
                const error = errors[person.id];
                const id = `salary-${person.id}`;
                return (
                  <li
                    key={person.id}
                    className="grid grid-cols-[minmax(0,1fr)_6.5rem] items-center gap-x-3 gap-y-1.5 sm:grid-cols-[minmax(0,1fr)_13rem_6.5rem]"
                  >
                    <span className="truncate text-sm font-medium max-sm:col-span-2">
                      {person.full_name}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        {person.code}
                      </span>
                    </span>
                    <MoneyInput
                      id={id}
                      name={id}
                      aria-label={`Lương cứng của ${person.full_name}`}
                      placeholder="Chưa nhập"
                      value={value.salary}
                      onValueChange={(salary) => change(person.id, { salary })}
                      {...errorProps(id, error)}
                    />
                    <div className="relative">
                      <Input
                        inputMode="decimal"
                        autoComplete="off"
                        aria-label={`Ngày nghỉ mỗi tháng của ${person.full_name}`}
                        placeholder={formatDays(usual)}
                        className="pr-13 text-right tabular-nums"
                        value={value.off}
                        onChange={(event) =>
                          change(person.id, { off: event.target.value })
                        }
                      />
                      <span aria-hidden className={UNIT}>
                        nghỉ
                      </span>
                    </div>
                    {error ? (
                      <p
                        id={`${id}-error`}
                        className="col-span-full text-sm text-destructive"
                      >
                        {error}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </FormSection>
        ))}
        <div aria-hidden className="-mt-4 flex-1" />
        <FormFooter>
          <p className="flex justify-between text-sm">
            <span className="text-muted-foreground">Tổng lương cứng</span>
            <strong className="tabular-nums">{formatVND(total)}</strong>
          </p>
          <FormMessage
            message={
              Object.keys(errors).length > 0
                ? "Có ô chưa đúng, xem dòng báo đỏ."
                : state.ok
                  ? undefined
                  : state.message
            }
          />
          <SlowNote pending={pending} />
          <Button
            type="submit"
            className="w-full"
            disabled={pending || changed.length === 0}
          >
            {pending
              ? "Đang lưu..."
              : changed.length > 0
                ? `Lưu lương của ${changed.length} người`
                : "Chưa có thay đổi"}
          </Button>
        </FormFooter>
      </form>
    </RecordSheet>
  );
}
