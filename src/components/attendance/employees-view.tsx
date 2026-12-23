"use client";

import { Plus } from "lucide-react";
import { useDeferredValue, useState, useTransition } from "react";

import {
  deleteEmployee,
  saveEmployee,
} from "@/app/(manager)/attendance/actions";
import { LIST_ABOVE_BUTTON } from "@/components/finance/delete-records";
import {
  errorProps,
  Field,
  FormFooter,
  FormMessage,
  NativeSelect,
  SlowNote,
} from "@/components/finance/fields";
import {
  Notice,
  RecordSheet,
  RowActions,
} from "@/components/finance/record-sheet";
import { useSubmit } from "@/components/finance/use-submit";
import { FLOATING_BUTTON } from "@/components/inventory/parts";
import { DataTable } from "@/components/manager/data-table";
import { SearchInput } from "@/components/manager/search-input";
import { StatusBadge } from "@/components/manager/status-badge";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  EMPLOYEE_STATUS,
  employeeStatus,
  type Employee,
} from "@/lib/attendance/types";
import { WEEKDAY_NAMES } from "@/lib/calendar";
import { formatDate } from "@/lib/format";
import { newRequestId } from "@/lib/request-id";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

type Option = { id: string; name: string };

/** Employee records (FR-H01). They have nothing to do with accounts. */
export function EmployeesView({
  rows,
  departments,
  today,
  canEdit,
}: {
  rows: Employee[];
  departments: Option[];
  today: string;
  canEdit: boolean;
}) {
  const [notice, setNotice] = useState<string>();
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  const [filter, setFilter] = useState("here");
  const [editing, setEditing] = useState<Partial<Employee> | null>(null);
  const [deleting, setDeleting] = useState<Employee | null>(null);

  const shown = rows.filter(
    (person) =>
      (filter === "all" ||
        (employeeStatus(person, today) === "left") === (filter === "left")) &&
      (!search ||
        matchesSearch(
          `${person.full_name} ${person.code} ${person.department} ${person.job_title ?? ""} ${person.phone ?? ""}`,
          search,
        )),
  );
  const { visible, more } = useRowLimit(shown);

  return (
    <div className={cn("space-y-3", canEdit && LIST_ABOVE_BUTTON)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          label="Tìm nhân viên"
          placeholder="Tìm tên, mã, bộ phận, điện thoại"
          value={query}
          onValueChange={setQuery}
        />
        <NativeSelect
          aria-label="Tình trạng"
          className="sm:w-44"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          options={[
            { value: "here", label: "Đang làm" },
            { value: "left", label: "Đã nghỉ việc" },
            { value: "all", label: "Tất cả" },
          ]}
        />
        {canEdit ? (
          <Button className={FLOATING_BUTTON} onClick={() => setEditing({})}>
            <Plus aria-hidden />
            Thêm nhân viên
          </Button>
        ) : null}
      </div>
      <Notice message={notice} />
      <DataTable<Employee>
        rows={visible}
        rowKey={(person) => person.id}
        empty={
          rows.length === 0
            ? !canEdit
              ? "Chưa có hồ sơ nào."
              : "Chưa có hồ sơ nào. Bấm “Thêm nhân viên” để bắt đầu; không cần tạo tài khoản."
            : "Không có nhân viên nào phù hợp."
        }
        footer={
          <span className="text-muted-foreground">{shown.length} người</span>
        }
        columns={[
          {
            key: "name",
            header: "Nhân viên",
            phone: "title",
            cell: (person) => (
              <span className="block">
                <span className="block font-medium">{person.full_name}</span>
                <span className="block text-xs text-muted-foreground">
                  {[person.code, person.job_title].filter(Boolean).join(" · ")}
                </span>
              </span>
            ),
          },
          {
            key: "department",
            header: "Bộ phận",
            phone: "meta",
            cell: (person) => person.department,
          },
          {
            key: "phone",
            header: "Điện thoại",
            phone: "meta",
            cell: (person) =>
              person.phone ? (
                <a
                  href={`tel:${person.phone.replace(/[^\d+]/g, "")}`}
                  className="inline-flex items-center underline underline-offset-4 pointer-coarse:min-h-11 stacked:-my-3"
                >
                  {person.phone}
                </a>
              ) : (
                <span className="stacked:hidden">—</span>
              ),
          },
          {
            key: "dates",
            header: "Làm việc",
            cell: (person) => (
              <span className="tabular-nums">
                {person.end_date
                  ? `${formatDate(person.start_date)} – ${formatDate(person.end_date)}`
                  : `từ ${formatDate(person.start_date)}`}
              </span>
            ),
          },
          {
            key: "off",
            header: "Nghỉ tuần",
            cell: (person) =>
              person.usual_day_off === null
                ? "Xoay ca"
                : WEEKDAY_NAMES[person.usual_day_off],
          },
          {
            key: "status",
            header: "Tình trạng",
            phone: "meta",
            cell: (person) => (
              <StatusBadge
                {...EMPLOYEE_STATUS[employeeStatus(person, today)]}
              />
            ),
          },
          ...(canEdit
            ? [
                {
                  key: "actions",
                  header: "",
                  align: "right" as const,
                  className: "w-10",
                  phone: "action" as const,
                  cell: (person: Employee) => (
                    <RowActions
                      label={person.full_name}
                      actions={[
                        { label: "Sửa", onSelect: () => setEditing(person) },
                        {
                          label: "Xóa",
                          destructive: true,
                          onSelect: () => setDeleting(person),
                        },
                      ]}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
      {more}
      {editing ? (
        <EmployeeEditor
          defaults={editing}
          departments={departments}
          today={today}
          onClose={() => setEditing(null)}
          onDone={(message) => {
            setEditing(null);
            setNotice(message);
          }}
        />
      ) : null}
      {deleting ? (
        <DeleteDialog
          person={deleting}
          onClose={() => setDeleting(null)}
          onDone={(message) => {
            setDeleting(null);
            setNotice(message);
          }}
        />
      ) : null}
    </div>
  );
}

function EmployeeEditor({
  defaults,
  departments,
  today,
  onClose,
  onDone,
}: {
  defaults: Partial<Employee>;
  departments: Option[];
  today: string;
  onClose: () => void;
  onDone: (message?: string) => void;
}) {
  const { state, pending, onSubmit, errors } = useSubmit(
    saveEmployee,
    (result) => onDone(result.message),
  );
  const [requestId] = useState(newRequestId);

  const field = (
    name: keyof Employee,
    label: string,
    props: React.ComponentProps<typeof Input> = {},
  ) => (
    <Field id={name} label={label} error={errors[name]}>
      <Input
        id={name}
        name={name}
        defaultValue={String(defaults[name] ?? "")}
        {...props}
        {...errorProps(name, errors[name])}
      />
    </Field>
  );

  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title={defaults.id ? "Sửa hồ sơ nhân viên" : "Thêm nhân viên"}
      description="Nhân viên không cần tài khoản đăng nhập."
    >
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex flex-1 flex-col gap-4 px-4"
      >
        <input type="hidden" name="id" value={defaults.id ?? ""} />
        <input type="hidden" name="request_id" value={requestId} />
        {field("full_name", "Họ tên", {
          placeholder: "Ví dụ: Nguyễn Thị Lan",
          maxLength: 200,
          autoComplete: "off",
        })}
        <div className="grid grid-cols-2 gap-4">
          <Field
            id="department_id"
            label="Bộ phận"
            error={errors.department_id}
          >
            <NativeSelect
              id="department_id"
              name="department_id"
              defaultValue={defaults.department_id ?? ""}
              placeholder="Chọn bộ phận"
              options={departments.map(({ id, name }) => ({
                value: id,
                label: name,
              }))}
              {...errorProps("department_id", errors.department_id)}
            />
          </Field>
          {field("job_title", "Chức danh", {
            placeholder: "Ví dụ: Bếp phó",
            maxLength: 100,
          })}
        </div>
        <div className="grid grid-cols-2 gap-4">
          {field("code", "Mã nhân viên", {
            placeholder: "Tự đánh số",
            maxLength: 20,
            autoComplete: "off",
          })}
          {field("phone", "Điện thoại", {
            type: "tel",
            maxLength: 30,
            autoComplete: "off",
          })}
        </div>
        <div className="grid grid-cols-2 gap-4">
          {field("start_date", "Ngày vào làm", {
            type: "date",
            defaultValue:
              defaults.start_date ??
              (defaults.id ? "" : `${today.slice(0, 7)}-01`),
          })}
          {field("end_date", "Ngày làm cuối", { type: "date" })}
        </div>
        <Field id="usual_day_off" label="Ngày nghỉ hằng tuần">
          <NativeSelect
            id="usual_day_off"
            name="usual_day_off"
            defaultValue={
              defaults.usual_day_off === null ||
              defaults.usual_day_off === undefined
                ? ""
                : String(defaults.usual_day_off)
            }
            placeholder="Xoay ca, không cố định"
            options={[1, 2, 3, 4, 5, 6, 0].map((day) => ({
              value: String(day),
              label: WEEKDAY_NAMES[day],
            }))}
          />
        </Field>
        <p className="text-sm text-muted-foreground">
          Ngày làm cuối để trống khi còn làm. Ngày nghỉ hằng tuần giúp điền công
          nhanh và tính tăng ca ngày nghỉ.
        </p>
        <div aria-hidden className="-mt-4 flex-1" />
        <FormFooter>
          <FormMessage ok={state.ok} message={state.message} />
          <SlowNote pending={pending} />
          <Button type="submit" className="w-full" disabled={pending}>
            {pending
              ? "Đang lưu..."
              : defaults.id
                ? "Lưu thay đổi"
                : "Thêm nhân viên"}
          </Button>
        </FormFooter>
      </form>
    </RecordSheet>
  );
}

function DeleteDialog({
  person,
  onClose,
  onDone,
}: {
  person: Employee;
  onClose: () => void;
  onDone: (message?: string) => void;
}) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Xóa hồ sơ {person.full_name}?</DialogTitle>
          <DialogDescription>
            Chỉ xóa được khi chưa chấm công ngày nào. Người đã nghỉ việc thì sửa
            hồ sơ và ghi ngày làm cuối, công cũ vẫn giữ nguyên.
          </DialogDescription>
        </DialogHeader>
        <FormMessage message={error} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Quay lại
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => {
              setError(undefined);
              startTransition(async () => {
                try {
                  const state = await deleteEmployee(person.id);
                  if (state.ok) onDone(`Đã xóa hồ sơ ${person.full_name}.`);
                  else setError(state.message);
                } catch {
                  setError(
                    "Không kết nối được máy chủ. Hãy bấm lại khi có mạng.",
                  );
                }
              });
            }}
          >
            {pending ? "Đang xóa..." : "Xóa"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
