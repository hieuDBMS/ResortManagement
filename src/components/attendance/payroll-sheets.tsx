"use client";

import { Fragment, useState, type FormEvent } from "react";

import { saveRules, saveSalaries } from "@/app/(manager)/attendance/actions";
import {
  errorProps,
  Field,
  FormFooter,
  FormMessage,
  MoneyInput,
  NativeSelect,
  SlowNote,
} from "@/components/finance/fields";
import { askToLeave } from "@/components/manager/ask";
import { RecordSheet } from "@/components/finance/record-sheet";
import { useSubmit } from "@/components/finance/use-submit";
import { FormSection } from "@/components/inventory/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDays } from "@/lib/attendance/days";
import { DEFAULT_DAYS_OFF, type Payroll } from "@/lib/attendance/payroll";
import {
  MAX_DAILY_WAGE,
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

const mayClose = async (changed: boolean) => !changed || (await askToLeave());

const UNIT =
  "pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground";

/** Filled in for the first month; the manager can change them. */
const SUGGESTED: Omit<PayrollRules, "from_month"> = {
  days_off: DEFAULT_DAYS_OFF,
  days_off_paid: true,
  hours_per_day: 8,
  ot_normal: 1.5,
  ot_rest_day: 2,
  ot_holiday: 3,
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
    name: Exclude<keyof PayrollRules, "from_month" | "days_off_paid">,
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
        !open &&
        !pending &&
        void mayClose(changed).then((yes) => yes && onClose())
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
          hint="Nhân viên tự chọn ngày. Khi có lương: nghỉ quá thì trừ lương theo ngày, nửa ngày trừ nửa; không nghỉ hết thì được nghỉ bù trong tháng sau, không cộng dồn, không trả thành tiền."
        >
          <div className="grid grid-cols-2 gap-4">
            {field("days_off", "Nghỉ mỗi tháng", "ngày")}
            <Field
              id="days_off_paid"
              label="Những ngày này"
              error={errors.days_off_paid}
            >
              <NativeSelect
                id="days_off_paid"
                name="days_off_paid"
                defaultValue={values.days_off_paid ? "yes" : "no"}
                options={[
                  { value: "yes", label: "Có lương" },
                  { value: "no", label: "Không lương" },
                ]}
                {...errorProps("days_off_paid", errors.days_off_paid)}
              />
            </Field>
          </div>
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
          ngày trong {label}); người trả theo ngày hoặc buổi thì dùng mức của
          người đó.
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

/**
 * "month": a salary; "day": a wage for each day worked (FR-H18); "session": the same for
 * who works one session a day (FR-H19). Both pay as many days off as are given with the
 * wage (FR-H20).
 */
type PayKind = "month" | "day" | "session";
type Typed = { kind: PayKind; amount: number | null; off: string };
const KINDS: Array<{ value: PayKind; label: string }> = [
  { value: "month", label: "Tháng" },
  { value: "day", label: "Ngày" },
  { value: "session", label: "Buổi" },
];
/** "Lương cả tháng", "Lương một ngày" and "Lương một buổi", for labels and messages. */
const SPAN: Record<PayKind, string> = {
  month: "cả tháng",
  day: "một ngày",
  session: "một buổi",
};

/** What a full month brings in; by the day it is known only for who has paid days off. */
const monthOf = ({ kind, amount, off }: Typed, days: number) => {
  if (kind === "month") return amount;
  return hasDaysOff(off) ? (amount ?? 0) * days : null;
};
const hasDaysOff = (off: string) => (readDecimal(off, 1) ?? 0) > 0;

/** What everybody is paid, in one list and saved together (FR-H12, FR-H18 to FR-H20). */
export function SalarySheet({ payroll, onClose, onDone }: SheetProps) {
  const people = payroll.groups.flatMap((group) =>
    group.rows.map((row) => row.person),
  );
  const savedOf = (person: string): Typed => {
    const pay = payroll.terms.pay[person];
    const off = pay?.days_off ?? null;
    const wage = pay?.daily_wage ?? null;
    return {
      kind: wage === null ? "month" : pay?.half_day ? "session" : "day",
      amount: wage ?? pay?.salary ?? null,
      off: off === null ? "" : formatDays(off),
    };
  };
  const [typed, setTyped] = useState<Record<string, Typed>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const valueOf = (person: string) => typed[person] ?? savedOf(person);

  const changed = people.flatMap(({ id }) => {
    const now = valueOf(id);
    const saved = savedOf(id);
    return now.kind !== saved.kind ||
      now.amount !== saved.amount ||
      now.off !== saved.off
      ? [{ id, ...now }]
      : [];
  });
  const values = people.map(({ id }) => valueOf(id));
  const total = values.reduce(
    (sum, value) => sum + (monthOf(value, payroll.days) ?? 0),
    0,
  );
  const notInTotal = values.filter(
    ({ kind, off }) => kind !== "month" && !hasDaysOff(off),
  ).length;
  const change = (person: string, next: Partial<Typed>) =>
    setTyped((all) => ({
      ...all,
      [person]: { ...(all[person] ?? savedOf(person)), ...next },
    }));
  /** A month's salary must not become a day's pay: the amount is typed again. */
  const changeKind = (person: string, kind: PayKind) => {
    const saved = savedOf(person);
    change(
      person,
      kind === saved.kind ? saved : { kind, amount: null, off: "" },
    );
  };

  const { state, pending, onSubmit } = useSubmit(
    () =>
      saveSalaries(
        payroll.month,
        changed.map(({ id, kind, amount, off }): SalaryChange => ({
          employee_id: id,
          monthly_salary: kind === "month" ? amount : null,
          daily_wage: kind === "month" ? null : amount,
          half_day: kind === "session",
          days_off:
            off.trim() && (kind === "month" || hasDaysOff(off))
              ? readDecimal(off, 1)
              : null,
        })),
      ),
    (result) => onDone(result.message),
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    const wrong: Record<string, string> = {};
    for (const { id, kind, amount, off } of changed) {
      const days = off.trim() ? readDecimal(off, 1) : 0;
      if (amount === null) {
        wrong[id] = `Nhập lương ${SPAN[kind]}.`;
      } else if (amount > (kind === "month" ? MAX_SALARY : MAX_DAILY_WAGE)) {
        wrong[id] =
          kind === "month"
            ? "Mức lương quá lớn."
            : `Lương ${SPAN[kind]} tối đa ${formatVND(MAX_DAILY_WAGE)}.`;
      } else if (days === null || days > 31) {
        wrong[id] = "Số ngày nghỉ từ 0 đến 31.";
      }
    }
    setErrors(wrong);
    if (Object.keys(wrong).length > 0) {
      event.preventDefault();
      // The list is long: go to the first line that is wrong.
      const first = people.find(({ id }) => wrong[id]);
      document.getElementById(`salary-${first?.id}`)?.focus();
    } else onSubmit(event);
  }

  const usual = payroll.terms.rules?.days_off ?? DEFAULT_DAYS_OFF;
  const daysOffPaid = payroll.terms.rules?.days_off_paid === true;
  return (
    <RecordSheet
      open
      wide
      onOpenChange={(open) =>
        !open &&
        !pending &&
        void mayClose(changed.length > 0).then((yes) => yes && onClose())
      }
      title="Mức lương"
      description={`Lương của từng người, áp dụng từ ${monthPeriod(payroll.month).label.toLowerCase()} cho đến lần đổi sau.`}
    >
      <form
        onSubmit={submit}
        noValidate
        className="flex flex-1 flex-col gap-4 px-4"
      >
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm text-muted-foreground">
          {[
            [
              "Tháng",
              daysOffPaid
                ? `Lương cứng, được nghỉ ${formatDays(usual)} ngày có lương; nghỉ quá thì trừ theo ngày.`
                : "Lương cứng của cả tháng.",
            ],
            ["Ngày", "Đi làm ngày nào tính lương ngày đó, nửa ngày tính nửa."],
            [
              "Buổi",
              "Mỗi ngày chỉ làm một buổi, làm buổi nào tính lương buổi đó.",
            ],
            [
              "nghỉ",
              `Số ngày nghỉ riêng của một người. Để trống: lương tháng là ${formatDays(usual)}, lương ngày và buổi là không có.`,
            ],
          ].map(([name, meaning]) => (
            <Fragment key={name}>
              <dt className="font-medium text-foreground">{name}</dt>
              <dd>{meaning}</dd>
            </Fragment>
          ))}
        </dl>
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
                const span = SPAN[value.kind];
                const monthly = value.kind === "month";
                return (
                  <li
                    key={person.id}
                    className="grid grid-cols-[minmax(0,1fr)_7.5rem] items-center gap-x-3 gap-y-1.5 sm:grid-cols-[minmax(0,1fr)_8rem_11rem_6.5rem]"
                  >
                    <span className="truncate text-sm font-medium">
                      {person.full_name}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        {person.code}
                      </span>
                    </span>
                    <NativeSelect
                      aria-label={`Cách trả lương của ${person.full_name}`}
                      options={KINDS}
                      value={value.kind}
                      onChange={(event) =>
                        changeKind(person.id, event.target.value as PayKind)
                      }
                    />
                    <MoneyInput
                      id={id}
                      name={id}
                      aria-label={`Lương ${span} của ${person.full_name}`}
                      placeholder={span[0].toUpperCase() + span.slice(1)}
                      value={value.amount}
                      onValueChange={(amount) => change(person.id, { amount })}
                      {...errorProps(id, error)}
                    />
                    <div className="relative">
                      <Input
                        inputMode="decimal"
                        autoComplete="off"
                        aria-label={`Ngày nghỉ mỗi tháng của ${person.full_name}`}
                        placeholder={monthly ? formatDays(usual) : "0"}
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
                    {!monthly &&
                    daysOffPaid &&
                    value.amount !== null &&
                    hasDaysOff(value.off) ? (
                      <p className="col-span-full text-xs text-muted-foreground">
                        Có {value.off.trim()}{" "}
                        {value.kind === "session" ? "buổi" : "ngày"} nghỉ hưởng
                        lương: làm đủ {payroll.days} ngày của tháng nhận{" "}
                        <span className="tabular-nums">
                          {formatVND(value.amount * payroll.days)}
                        </span>
                      </p>
                    ) : null}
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
          <p className="flex justify-between gap-3 text-sm">
            <span className="text-muted-foreground">
              Tổng lương tháng
              {notInTotal > 0
                ? `, chưa kể ${notInTotal} người theo ngày, buổi`
                : ""}
            </span>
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
