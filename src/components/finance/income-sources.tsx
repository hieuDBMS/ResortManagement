"use client";

import { Pencil, X } from "lucide-react";
import { useState } from "react";

import { FormFooter, FormMessage } from "@/components/finance/fields";
import { RecordSheet } from "@/components/finance/record-sheet";
import { NewSource, useSaveSource } from "@/components/finance/source-select";
import { FormSection } from "@/components/inventory/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  cleanName,
  hasFixedName,
  SOURCE_NAME_LENGTH,
} from "@/lib/finance/sources";
import type { FinanceCatalogs, Option } from "@/lib/finance/types";

/**
 * The list of income sources, kept by managers (FR-F24): add one, change its name, or take
 * it out of use. Nothing is deleted, because older incomes belong to it. Mount it to open it.
 */
export function IncomeSources({
  incomeCategories: used,
  hiddenIncomeCategories: hidden,
  onClose,
}: Pick<FinanceCatalogs, "incomeCategories" | "hiddenIncomeCategories"> & {
  onClose: () => void;
}) {
  const { save, pending, result, clear } = useSaveSource();
  /** The one whose name is being changed. */
  const [editing, setEditing] = useState<Option | null>(null);
  /** Why the new name was refused: said in its row, where the person is looking. */
  const refused = editing && !result.ok ? result.message : undefined;

  /** Starts or gives up changing a name; what was said before is about something else. */
  function rename(source: Option | null) {
    clear();
    setEditing(source);
  }

  const list = (sources: Option[], inUse: boolean) => (
    <ul className="-my-1 divide-y divide-border/70">
      {sources.map((source) =>
        editing?.id === source.id ? (
          <li key={source.id} className="py-1">
            <NameField
              name={editing.name}
              error={refused}
              disabled={pending}
              onNameChange={(name) => setEditing({ ...editing, name })}
              onSave={() =>
                save({ ...editing, is_active: inUse }, () => setEditing(null))
              }
              onCancel={() => rename(null)}
            />
          </li>
        ) : (
          <li key={source.id} className="flex min-h-11 items-center gap-1 py-1">
            <span className="min-w-0 flex-1 text-sm wrap-break-word">
              {source.name}
            </span>
            {hasFixedName(source.name) ? null : (
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground"
                disabled={pending}
                aria-label={`Đổi tên ${source.name}`}
                onClick={() => rename(source)}
              >
                <Pencil aria-hidden />
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="w-20"
              disabled={pending}
              aria-label={`${inUse ? "Ẩn" : "Dùng lại"} ${source.name}`}
              onClick={() => save({ ...source, is_active: !inUse })}
            >
              {inUse ? "Ẩn" : "Dùng lại"}
            </Button>
          </li>
        ),
      )}
    </ul>
  );

  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Nguồn thu"
      description="Nguồn mới có ngay khi ghi khoản thu, trong bộ lọc, báo cáo và file Excel."
    >
      <div className="flex flex-1 flex-col px-4">
        <div className="flex-1 space-y-4 pb-4">
          <FormSection
            title="Thêm nguồn thu"
            hint="Mỗi thứ bán ra là một nguồn riêng, để biết từng thứ thu được bao nhiêu."
          >
            <NewSource
              names={used.map(({ name }) => name)}
              onAdded={() => {}}
            />
          </FormSection>
          <FormSection
            title="Đang dùng"
            hint="Nguồn không có bút sửa giữ nguyên tên: máy dùng tên đó để đọc hóa đơn và tính giá vốn."
          >
            {list(used, true)}
          </FormSection>
          {hidden.length > 0 ? (
            <FormSection
              title="Đã ẩn"
              hint="Không chọn được khi ghi khoản mới. Khoản cũ vẫn giữ nguồn của nó."
            >
              {list(hidden, false)}
            </FormSection>
          ) : null}
        </div>
        <FormFooter>
          {refused ? null : (
            <FormMessage ok={result.ok} message={result.message} />
          )}
          <Button variant="outline" className="w-full" onClick={onClose}>
            Xong
          </Button>
        </FormFooter>
      </div>
    </RecordSheet>
  );
}

function NameField({
  name,
  error,
  disabled,
  onNameChange,
  onSave,
  onCancel,
}: {
  name: string;
  error?: string;
  disabled: boolean;
  onNameChange: (name: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <div className="flex gap-2">
        <Input
          aria-label="Tên nguồn thu"
          aria-invalid={Boolean(error)}
          autoFocus
          autoComplete="off"
          maxLength={SOURCE_NAME_LENGTH}
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
        />
        <Button type="submit" disabled={disabled || !cleanName(name)}>
          Lưu
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Không đổi tên nữa"
          onClick={onCancel}
        >
          <X aria-hidden />
        </Button>
      </div>
      <FormMessage message={error} />
    </form>
  );
}
