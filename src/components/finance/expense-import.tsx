"use client";

import { ChevronDown, FileSpreadsheet, Loader2 } from "lucide-react";
import { useMemo, useRef, useState, useTransition } from "react";

import {
  importExpenses,
  recordedExpenses,
  type Named,
} from "@/app/(manager)/finance/actions";
import {
  Field,
  FormFooter,
  FormMessage,
  NativeSelect,
  SlowNote,
} from "@/components/finance/fields";
import { RecordSheet } from "@/components/finance/record-sheet";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import { dayMonth, dayName } from "@/lib/calendar";
import { payerOptions, paysFromFunds } from "@/lib/finance/boss";
import {
  departmentName,
  describeExpense,
  FARM_CATEGORY,
  findByName,
  isFarm,
  planExpenses,
  readExpenseBook,
  type ExpenseBook,
  type PlannedExpense,
  type RecordedExpense,
} from "@/lib/finance/expense-import";
import { cashDefaults } from "@/lib/finance/forms";
import {
  formatPriceLine,
  itemAmount,
  itemsTotal,
  type LineItem,
} from "@/lib/finance/items";
import type { FinanceCatalogs, Option } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";
import { newRequestId } from "@/lib/request-id";
import { cn } from "@/lib/utils";

const MAX_BYTES = 5 * 1024 * 1024;

/** The value of a name in a list that is added with the save. */
const NEW = "new:";
const namedOf = (value: string): Named =>
  value.startsWith(NEW) ? { name: value.slice(NEW.length) } : { id: value };

/** The list, with a name in front that is not on it yet. */
const optionsWith = (options: Option[], name: string) => [
  ...(name && !findByName(options, name)
    ? [{ value: NEW + name, label: `${name} (thêm mới)` }]
    : []),
  ...options.map((option) => ({ value: option.id, label: option.name })),
];
const chosenFor = (options: Option[], name: string) =>
  name ? (findByName(options, name)?.id ?? NEW + name) : "";

type Read = {
  file: string;
  book: ExpenseBook;
  recorded: RecordedExpense[];
  requestId: string;
};

/**
 * Expenses from an Excel file that is kept by hand (FR-E08): a sheet per department, a
 * row per purchase. Shows every day with its lines before anything is saved, and leaves
 * out what is in the books already. Mount it to open it.
 */
export function ExpenseImport({
  catalogs,
  today,
  onClose,
  onDone,
}: {
  catalogs: FinanceCatalogs;
  today: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [read, setRead] = useState<Read | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const cash = cashDefaults(catalogs);
  const [thousands, setThousands] = useState(true);
  const [category, setCategory] = useState("");
  const [method, setMethod] = useState(cash.payment_method_id ?? "");
  /** Until the manager chooses: the boss pays, or the cash fund for the restaurant. */
  const [payer, setPayer] = useState("");
  /** The department of each sheet, by the name of the sheet. */
  const [departments, setDepartments] = useState<Record<string, string>>({});
  /** Days ("Vườn|2026-12-02|0") and lines ("...|0#3") that the manager took out. */
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());

  const sheets = useMemo(
    () =>
      (read?.book.sheets ?? []).map((sheet) => {
        const department = departments[sheet.sheet] ?? "";
        const name = department.startsWith(NEW)
          ? department.slice(NEW.length)
          : (catalogs.departments.find(({ id }) => id === department)?.name ??
            "");
        const factor = thousands ? 1000 : 1;
        return {
          ...sheet,
          department,
          name,
          written: sheet.written === null ? null : sheet.written * factor,
          total: sheet.lines.reduce(
            (sum, line) => sum + Math.round(line.amount * factor),
            0,
          ),
          days: planExpenses(sheet, {
            factor,
            departmentId: department.startsWith(NEW) ? null : department,
            recorded: read!.recorded,
          }),
        };
      }),
    [read, departments, thousands, catalogs.departments],
  );
  const payers = payerOptions(catalogs.accounts);
  const account =
    payer ||
    (sheets.some(({ name }) => name && paysFromFunds(name))
      ? (cash.account_id ?? "")
      : payers[0].value);
  const chosen = sheets.flatMap(({ days, department, name }) =>
    days
      .filter(({ key }) => !left.has(key))
      .map((day) => ({
        ...day,
        items: day.items.filter((_, i) => !left.has(lineKey(day, i))),
        department,
        name,
      }))
      .filter(({ items }) => items.length > 0),
  );
  const total = chosen.reduce((sum, day) => sum + itemsTotal(day.items), 0);
  const skipped = sheets.reduce(
    (sum, { problems }) => sum + problems.length,
    0,
  );
  const known = sheets.reduce(
    (sum, { days }) => sum + days.reduce((n, day) => n + day.known.length, 0),
    0,
  );

  /** Takes a day or a line out, or back in. */
  function pick(key: string, picked: boolean) {
    const next = new Set(left);
    if (picked) next.delete(key);
    else next.add(key);
    setLeft(next);
  }

  async function open(picked: File) {
    setError(undefined);
    setRead(null);
    if (!/\.xlsx$/i.test(picked.name)) {
      setError(
        "Chỉ nhận file Excel .xlsx. File .xls cũ hãy lưu lại thành .xlsx.",
      );
      return;
    }
    if (picked.size > MAX_BYTES) {
      setError("File quá lớn (tối đa 5 MB).");
      return;
    }
    setReading(true);
    try {
      const { default: readWorkbook } = await import("read-excel-file/browser");
      const book = readExpenseBook(await readWorkbook(picked), today);
      if ("error" in book) setError(book.error);
      else await compare(picked.name, book);
    } catch {
      setError("Không đọc được file này. Hãy mở bằng Excel, lưu lại rồi thử.");
    }
    setReading(false);
  }

  /** Asks what is in the books on the days of the file; without it nothing is shown. */
  async function compare(file: string, book: ExpenseBook) {
    const dates = book.sheets
      .flatMap(({ lines }) => lines.map(({ date }) => date))
      .sort();
    const recorded = await recordedExpenses(
      dates[0] ?? today,
      dates.at(-1) ?? today,
    ).catch(() => null);
    if (!recorded || recorded.error !== null) {
      setError(
        recorded?.error ??
          "Chưa so được với sổ nên chưa hiện nội dung file. Hãy chọn lại file khi có mạng.",
      );
      return;
    }
    const names = book.sheets.map(({ sheet }) => departmentName(sheet));
    setThousands(book.thousands);
    setDepartments(
      Object.fromEntries(
        book.sheets.map(({ sheet }, i) => [
          sheet,
          chosenFor(catalogs.departments, names[i]),
        ]),
      ),
    );
    setCategory(
      names.some(isFarm)
        ? chosenFor(catalogs.expenseCategories, FARM_CATEGORY)
        : "",
    );
    setLeft(new Set());
    setRead({ file, book, recorded: recorded.data, requestId: newRequestId() });
  }

  function save() {
    if (!read) return;
    if (chosen.some(({ department }) => !department)) {
      setError("Chọn bộ phận cho từng phần của file.");
      return;
    }
    if (!category) {
      setError("Chọn hạng mục chi.");
      return;
    }
    if (!account || !method) {
      setError("Chọn quỹ chi tiền và phương thức.");
      return;
    }
    if (!navigator.onLine) {
      setError("Đang mất mạng nên chưa lưu. Hãy bấm lại khi có mạng.");
      return;
    }
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await importExpenses({
          request_id: read.requestId,
          category: namedOf(category),
          account_id: account,
          payment_method_id: method,
          expenses: chosen.map((day) => ({
            expense_date: day.date,
            department: namedOf(day.department),
            description: describeExpense(day.name, day.unsure),
            items: day.items,
          })),
        });
        if (state.ok) {
          onDone([state.message, state.elsewhere].filter(Boolean).join(" "));
        } else setError(state.message);
      } catch {
        setError(
          "Mất kết nối khi đang lưu. Hãy bấm lại khi có mạng, không khoản nào bị ghi trùng.",
        );
      }
    });
  }

  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title="Nhập khoản chi từ Excel"
      description="Mỗi sheet là một bộ phận, mỗi ngày thành một khoản chi, ghi rõ từng mục."
      wide
    >
      <div className="flex flex-1 flex-col gap-4 px-4">
        <Button
          variant={read ? "outline" : "default"}
          disabled={reading || pending}
          onClick={() => inputRef.current?.click()}
        >
          {reading ? (
            <Loader2 aria-hidden className="animate-spin" />
          ) : (
            <FileSpreadsheet aria-hidden />
          )}
          {reading ? "Đang đọc file..." : read ? "Chọn file khác" : "Chọn file"}
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          aria-label="Chọn file Excel"
          onChange={(event) => {
            const picked = event.target.files?.[0];
            event.target.value = ""; // the corrected file has the same name
            if (picked) void open(picked);
          }}
        />

        {read ? (
          <>
            <p role="status" className="text-sm break-words">
              <span className="font-medium">{read.file}</span>: {chosen.length}{" "}
              khoản sẽ ghi
              {known > 0 ? `, ${known} dòng đã có trong sổ nên bỏ qua` : ""}
              {skipped > 0 ? (
                <span className="text-destructive">
                  , {skipped} dòng chưa đọc được
                </span>
              ) : null}
              .
            </p>
            <div className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2 sm:p-4">
              <Field id="import-unit" label="Số tiền trong file">
                <NativeSelect
                  id="import-unit"
                  value={thousands ? "k" : "d"}
                  onChange={(event) => setThousands(event.target.value === "k")}
                  options={[
                    { value: "k", label: "Nghìn (100 = 100.000 ₫)" },
                    { value: "d", label: "Đồng (ghi đủ số)" },
                  ]}
                />
              </Field>
              <Field id="import-category" label="Hạng mục">
                <NativeSelect
                  id="import-category"
                  placeholder="Chọn hạng mục"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  options={optionsWith(
                    catalogs.expenseCategories,
                    FARM_CATEGORY,
                  )}
                />
              </Field>
              <Field id="import-account" label="Chi từ quỹ">
                <NativeSelect
                  id="import-account"
                  placeholder="Chọn quỹ"
                  value={account}
                  onChange={(event) => setPayer(event.target.value)}
                  options={payers}
                />
              </Field>
              <Field id="import-method" label="Phương thức">
                <NativeSelect
                  id="import-method"
                  placeholder="Chọn phương thức"
                  value={method}
                  onChange={(event) => setMethod(event.target.value)}
                  options={catalogs.paymentMethods.map(({ id, name }) => ({
                    value: id,
                    label: name,
                  }))}
                />
              </Field>
            </div>
            {sheets.map((sheet) => (
              <section
                key={sheet.sheet}
                aria-label={`Phần ${sheet.sheet}`}
                className="overflow-hidden rounded-xl border"
              >
                <div className="space-y-2 border-b bg-muted/40 p-3">
                  <div className="flex items-center gap-3">
                    <NativeSelect
                      aria-label={`Bộ phận của phần ${sheet.sheet}`}
                      placeholder="Chọn bộ phận"
                      className="min-w-0 flex-1 bg-background sm:max-w-64"
                      value={sheet.department}
                      onChange={(event) =>
                        setDepartments({
                          ...departments,
                          [sheet.sheet]: event.target.value,
                        })
                      }
                      options={optionsWith(
                        catalogs.departments,
                        departmentName(sheet.sheet),
                      )}
                    />
                    <span className="ml-auto text-right">
                      <span className="block font-semibold tabular-nums">
                        {formatVND(sheet.total)}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {sheet.lines.length} dòng
                      </span>
                    </span>
                  </div>
                  {sheet.written === null ? null : sheet.written ===
                    sheet.total ? (
                    <p className="text-xs text-muted-foreground">
                      Khớp dòng tổng cộng trong file.
                    </p>
                  ) : (
                    <p className="text-xs text-destructive">
                      Dòng tổng cộng trong file ghi {formatVND(sheet.written)},
                      khác tổng các dòng.
                    </p>
                  )}
                </div>
                <ul className="divide-y">
                  {sheet.problems.map(({ row, text, problem }) => (
                    <li
                      key={`dòng ${row}`}
                      className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm"
                    >
                      <span className="min-w-0">
                        <span className="block font-medium break-words">
                          {text}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          Dòng {row} · {problem}
                        </span>
                      </span>
                      <StatusBadge label="Bỏ qua" tone="critical" />
                    </li>
                  ))}
                  {sheet.days.map((day) => (
                    <Day
                      key={day.key}
                      day={day}
                      today={today}
                      left={left}
                      onPick={pick}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </>
        ) : (
          <div className="rounded-xl border border-dashed px-4 py-6 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">
              File cần có ba cột: Ngày, Nội dung, Số tiền
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Tên sheet là tên bộ phận: Vườn, Ao tôm. Gà là Nuôi gà.</li>
              <li>
                Ngày ghi 02/12 hoặc 02/12/2026. Để trống là cùng ngày trên.
              </li>
              <li>Số tiền ghi theo nghìn đồng cũng được: 100 là 100.000 ₫.</li>
              <li>
                Dòng đã có trong sổ tự bỏ qua, nên gửi lại file dài hơn không bị
                ghi trùng.
              </li>
            </ul>
          </div>
        )}

        <div aria-hidden className="-mt-4 flex-1" />
        <FormFooter>
          <FormMessage message={error} />
          <SlowNote pending={pending} />
          <Button
            className="w-full tabular-nums"
            disabled={pending || reading || chosen.length === 0}
            onClick={save}
          >
            {pending
              ? "Đang lưu..."
              : chosen.length > 0
                ? `Ghi ${chosen.length} khoản chi · ${formatVND(total)}`
                : read
                  ? "Không có khoản mới để ghi"
                  : "Chọn file để xem trước"}
          </Button>
        </FormFooter>
      </div>
    </RecordSheet>
  );
}

const lineKey = (day: PlannedExpense, index: number) => `${day.key}#${index}`;

/** "Thứ Tư, 02/12"; the year too when it is another one. */
const dayTitle = (date: string, today: string) =>
  `${dayName(date, today)}, ${dayMonth(date)}${date.slice(0, 4) === today.slice(0, 4) ? "" : `/${date.slice(0, 4)}`}`;

/** A day of a sheet: its lines, what is odd about it, and whether to record it. */
function Day({
  day,
  today,
  left,
  onPick,
}: {
  day: PlannedExpense;
  today: string;
  /** Days and lines that are taken out. */
  left: ReadonlySet<string>;
  onPick: (key: string, picked: boolean) => void;
}) {
  const done = day.items.length === 0;
  const picked = !done && !left.has(day.key);
  const title = dayTitle(day.date, today);
  const amount = itemsTotal(
    day.items.filter((_, i) => !left.has(lineKey(day, i))),
  );
  return (
    <li className={cn("text-sm", !picked && "text-muted-foreground")}>
      <details className="group/day" open={!done}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-3 py-2 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
          <input
            type="checkbox"
            aria-label={`Ghi ${title}`}
            className="size-4 shrink-0 accent-primary pointer-coarse:size-5"
            checked={picked}
            disabled={done}
            // Only the box: the rest of the row opens the lines.
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => onPick(day.key, event.target.checked)}
          />
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium">{title}</span>
            {done ? <StatusBadge label="Đã có trong sổ" tone="good" /> : null}
            {day.unsure ? (
              <StatusBadge label="Ngày có dấu (?)" tone="warning" />
            ) : null}
            {day.date > today ? (
              <StatusBadge label="Ngày chưa tới" tone="warning" />
            ) : null}
          </span>
          <span className="shrink-0 font-medium tabular-nums">
            {formatVND(done ? itemsTotal(day.known) : amount)}
          </span>
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open/day:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <ul className="space-y-1 px-3 pb-2.5 pl-10 pointer-coarse:pl-11">
          {day.items.map((item, i) => {
            const out = left.has(lineKey(day, i));
            return (
              <li key={i}>
                <Line item={item} out={out} />
                {day.similar[i] ? (
                  <div className="mt-1 mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <StatusBadge label="Có thể trùng" tone="warning" />
                    <span className="min-w-0">
                      Cùng ngày, cùng tiền với {day.similar[i]}.
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      className="pointer-coarse:h-11"
                      onClick={() => onPick(lineKey(day, i), out)}
                    >
                      {out ? "Ghi lại dòng này" : "Bỏ dòng này"}
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
          {day.known.map((item, i) => (
            <li key={`đã có ${i}`}>
              <Line
                item={item}
                note={done ? undefined : "đã có trong sổ"}
                out
              />
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}

/** A line of the file; `out` when it is not recorded. */
const Line = ({
  item,
  note,
  out,
}: {
  item: LineItem;
  note?: string;
  out: boolean;
}) => (
  <div
    className={cn(
      "flex items-baseline justify-between gap-3",
      out && "text-muted-foreground",
    )}
  >
    <span className="min-w-0 break-words">
      {item.name}
      {item.quantity === 1 && !item.unit ? null : (
        // Goes to the next line as a whole.
        <>
          {" "}
          <span className="inline-block">({formatPriceLine(item)})</span>
        </>
      )}
      {note ? ` · ${note}` : ""}
    </span>
    <span className={cn("shrink-0 tabular-nums", out && "line-through")}>
      {formatVND(itemAmount(item))}
    </span>
  </div>
);
