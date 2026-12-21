"use client";

import { useState, useTransition } from "react";

import { closeMonth, reopenMonth } from "@/app/(manager)/attendance/actions";
import type { FormState } from "@/app/(manager)/finance/actions";
import type { Marks } from "@/components/attendance/use-marks";
import { Field, FormMessage, SlowNote } from "@/components/finance/fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  OVERTIME_WARNING_MINUTES,
  totalsOf,
  type MonthDay,
} from "@/lib/attendance/days";
import type { AttendanceSheet } from "@/lib/attendance/types";
import { monthPeriod } from "@/lib/finance/period";

const OFFLINE = "Đang mất mạng nên chưa làm được. Hãy thử lại khi có mạng.";
const NO_ANSWER = "Không kết nối được máy chủ. Hãy bấm lại khi có mạng.";

/** Runs an action; doing any of these twice changes nothing more. */
function useAction(onDone: () => void) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  function run(action: () => Promise<FormState>) {
    if (!navigator.onLine) {
      setError(OFFLINE);
      return;
    }
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await action();
        if (state.ok) onDone();
        else setError(state.message);
      } catch {
        setError(NO_ANSWER);
      }
    });
  }
  return { error, pending, run };
}

const SHOWN = 5;
/** "Lan (2), Minh (1) và 3 người khác" */
function names(list: Array<{ name: string; count: number }>): string {
  const first = list
    .slice(0, SHOWN)
    .map(({ name, count }) => `${name} (${count})`)
    .join(", ");
  return list.length > SHOWN
    ? `${first} và ${list.length - SHOWN} người khác`
    : first;
}

/** Closes a month after showing what is still open (FR-H08). */
export function CloseDialog({
  sheet,
  days,
  marks,
  onClose,
}: {
  sheet: AttendanceSheet;
  days: MonthDay[];
  marks: Marks;
  onClose: () => void;
}) {
  const { error, pending, run } = useAction(onClose);
  const label = monthPeriod(sheet.month).label;
  const over = monthPeriod(sheet.month).to <= sheet.today;

  const missing: Array<{ name: string; count: number }> = [];
  const overtime: string[] = [];
  const unexplained: Array<{ name: string; count: number }> = [];
  for (const person of sheet.people) {
    const values = marks.values[person.id] ?? {};
    const totals = totalsOf(person, values, days, marks.codes, sheet.today);
    const name = person.full_name;
    if (totals.missing > 0) missing.push({ name, count: totals.missing });
    if (totals.overtimeTotal > OVERTIME_WARNING_MINUTES) overtime.push(name);
    const count = Object.values(values).filter(
      (value) =>
        !value.note && marks.codes.get(value.code_id)?.category === "absent",
    ).length;
    if (count > 0) unexplained.push({ name, count });
  }
  const { rules, pay } = sheet.payroll;
  const noSalary = sheet.people.filter((person) => !pay[person.id]);
  const blocked = !over
    ? `${label} chưa hết nên chưa chốt được.`
    : marks.count > 0
      ? `Còn ${marks.count} ô chưa lưu. Lưu lại trước rồi chốt.`
      : missing.length > 0
        ? `Còn ngày chưa chấm: ${names(missing)}.`
        : null;

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Chốt công {label.toLowerCase()}</DialogTitle>
          <DialogDescription>
            Sau khi chốt, ngày công, mức lương và quy tắc tính lương của tháng
            này giữ nguyên cho đến khi quản lý mở lại.
          </DialogDescription>
        </DialogHeader>
        {blocked ? (
          <p role="alert" className="text-sm text-destructive">
            {blocked}
          </p>
        ) : (
          <p className="text-sm">
            Đã chấm đủ cho {sheet.people.length} nhân viên.
          </p>
        )}
        {unexplained.length > 0 ||
        overtime.length > 0 ||
        !rules ||
        noSalary.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {rules ? null : (
              <li>Chưa đặt quy tắc tính lương (mục Bảng lương).</li>
            )}
            {noSalary.length > 0 ? (
              <li>
                {noSalary.length} người chưa có lương cứng, bảng lương sẽ thiếu
                những người này.
              </li>
            ) : null}
            {unexplained.length > 0 ? (
              <li>Vắng không phép chưa có ghi chú: {names(unexplained)}.</li>
            ) : null}
            {overtime.length > 0 ? (
              <li>Tăng ca hơn 40 giờ trong tháng: {overtime.join(", ")}.</li>
            ) : null}
          </ul>
        ) : null}
        <FormMessage message={error} />
        <SlowNote pending={pending} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Quay lại
          </Button>
          <Button
            disabled={pending || blocked !== null}
            onClick={() => run(() => closeMonth(sheet.month))}
          >
            {pending ? "Đang chốt..." : "Chốt công"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ReopenDialog({
  month,
  onClose,
}: {
  month: string;
  onClose: () => void;
}) {
  const { error, pending, run } = useAction(onClose);
  const [reason, setReason] = useState("");
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Mở lại {monthPeriod(month).label.toLowerCase()}?
          </DialogTitle>
          <DialogDescription>
            Ngày công sẽ sửa được trở lại. Nhớ chốt lại và xuất bảng công mới
            sau khi sửa.
          </DialogDescription>
        </DialogHeader>
        <Field id="reopen-reason" label="Lý do">
          <Textarea
            id="reopen-reason"
            rows={2}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Ví dụ: sửa công ngày 12 của bộ phận bếp"
          />
        </Field>
        <FormMessage message={error} />
        <SlowNote pending={pending} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Quay lại
          </Button>
          <Button
            disabled={pending || !reason.trim()}
            onClick={() => run(() => reopenMonth(month, reason))}
          >
            {pending ? "Đang mở..." : "Mở lại"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
