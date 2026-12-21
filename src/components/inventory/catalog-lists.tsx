"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

import { saveCatalogEntry } from "@/app/(manager)/inventory/actions";
import { FormMessage } from "@/components/finance/fields";
import { RecordSheet } from "@/components/finance/record-sheet";
import { DeleteEntryDialog } from "@/components/inventory/delete-entry";
import { FormSection } from "@/components/inventory/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CatalogEntry, InventoryCatalogs } from "@/lib/inventory/types";
import { cn } from "@/lib/utils";

/** Names of the warehouses and item categories (FR-I02). Mount it to open it. */
export function CatalogLists({
  warehouses,
  categories,
  onClose,
}: InventoryCatalogs & { onClose: () => void }) {
  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Kho và nhóm hàng"
      description="Mục đã ẩn không chọn được khi lập phiếu mới. Mục chưa dùng lần nào thì xóa hẳn được."
    >
      <div className="space-y-4 px-4 pb-6">
        <EntryList
          title="Kho"
          table="warehouses"
          entries={warehouses}
          placeholder="Tên kho mới"
        />
        <EntryList
          title="Nhóm hàng"
          table="item_categories"
          entries={categories}
          placeholder="Tên nhóm mới"
        />
      </div>
    </RecordSheet>
  );
}

function EntryList({
  title,
  table,
  entries,
  placeholder,
}: {
  title: string;
  table: "warehouses" | "item_categories";
  entries: CatalogEntry[];
  placeholder: string;
}) {
  const [names, setNames] = useState<Record<string, string>>({});
  const [added, setAdded] = useState("");
  const [deleting, setDeleting] = useState<CatalogEntry | null>(null);
  const [result, setResult] = useState<{ ok?: boolean; message?: string }>({});
  const [pending, startTransition] = useTransition();

  function save(
    entry: { id?: string; name: string; is_active: boolean },
    onSaved: () => void,
  ) {
    startTransition(async () => {
      try {
        const state = await saveCatalogEntry(table, entry);
        setResult(state);
        if (state.ok) onSaved();
      } catch {
        setResult({ message: "Không kết nối được máy chủ. Hãy thử lại." });
      }
    });
  }

  return (
    <FormSection title={title}>
      <ul className="space-y-2">
        {entries.map((entry) => {
          const name = names[entry.id] ?? entry.name;
          const changed = name.trim() !== entry.name && name.trim() !== "";
          return (
            <li key={entry.id} className="flex gap-2">
              <Input
                aria-label={`Tên: ${entry.name}`}
                value={name}
                maxLength={100}
                className={cn(!entry.is_active && "text-muted-foreground")}
                onChange={(event) =>
                  setNames({ ...names, [entry.id]: event.target.value })
                }
              />
              <Button
                type="button"
                variant={changed ? "default" : "outline"}
                className="w-16"
                disabled={pending}
                aria-label={`${changed ? "Lưu" : entry.is_active ? "Ẩn" : "Hiện"} ${entry.name}`}
                onClick={() =>
                  save(
                    {
                      id: entry.id,
                      name: changed ? name : entry.name,
                      is_active: changed ? entry.is_active : !entry.is_active,
                    },
                    () => setNames({}),
                  )
                }
              >
                {changed ? "Lưu" : entry.is_active ? "Ẩn" : "Hiện"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={pending}
                aria-label={`Xóa ${entry.name}`}
                onClick={() => setDeleting(entry)}
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          );
        })}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          save({ name: added, is_active: true }, () => setAdded(""));
        }}
      >
        <Input
          aria-label={placeholder}
          placeholder={placeholder}
          value={added}
          maxLength={100}
          onChange={(event) => setAdded(event.target.value)}
        />
        <Button
          type="submit"
          variant="outline"
          className="w-16"
          disabled={pending || !added.trim()}
        >
          Thêm
        </Button>
      </form>
      <FormMessage ok={result.ok} message={result.message} />
      {deleting ? (
        <DeleteEntryDialog
          entry={{ table, ...deleting }}
          onClose={() => setDeleting(null)}
          onDone={(message) => {
            setDeleting(null);
            setResult({ ok: true, message });
          }}
        />
      ) : null}
    </FormSection>
  );
}
