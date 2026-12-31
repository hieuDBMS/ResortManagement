"use client";

import { FolderPlus, Plus, UtensilsCrossed } from "lucide-react";
import { useDeferredValue, useState, useTransition } from "react";

import {
  deleteMenuCategory,
  deleteMenuItem,
  setDishAvailable,
} from "@/app/(manager)/menu/actions";
import { ask } from "@/components/manager/ask";
import { LIST_ABOVE_BUTTON } from "@/components/finance/delete-records";
import { Notice, RowActions } from "@/components/finance/record-sheet";
import { FLOATING_BUTTON } from "@/components/inventory/parts";
import { MenuCategoryEditor } from "@/components/menu/menu-category-editor";
import { MenuItemEditor } from "@/components/menu/menu-item-editor";
import { DataTable } from "@/components/manager/data-table";
import { SearchInput } from "@/components/manager/search-input";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import type { Labelled } from "@/lib/domain";
import { formatVND } from "@/lib/format";
import { menuImageUrl } from "@/lib/menu/images";
import { removeMenuImage } from "@/lib/menu/image-upload";
import { TRANSLATED } from "@/lib/menu/languages";
import {
  TAG_LABEL,
  type MenuCategory,
  type MenuItem,
  type PublicMenu,
} from "@/lib/menu/types";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

export function dishStatus(item: MenuItem): Labelled {
  if (!item.is_active) return { label: "Đang ẩn", tone: "neutral" };
  if (!item.is_available) return { label: "Hết món", tone: "warning" };
  return { label: "Đang bán", tone: "good" };
}

const translatedCount = (item: { name: MenuItem["name"] }) =>
  TRANSLATED.filter(({ code }) => item.name[code]).length;

/**
 * The menu in the console (FR-Q02, FR-Q11): managers add and change dishes and
 * groups; whoever handles orders marks a dish sold out with one tap.
 */
export function MenuView({
  menu,
  canEdit,
  canHandle,
}: {
  menu: PublicMenu;
  canEdit: boolean;
  canHandle: boolean;
}) {
  const [notice, setNotice] = useState<string>();
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  const [editing, setEditing] = useState<Partial<MenuItem> | null>(null);
  const [category, setCategory] = useState<Partial<MenuCategory> | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (work: () => Promise<{ message?: string }>) =>
    startTransition(async () => {
      try {
        setNotice((await work()).message);
      } catch {
        setNotice("Mất kết nối. Kiểm tra mạng rồi thử lại.");
      }
    });

  const matching = menu.items.filter(
    (item) =>
      !search ||
      matchesSearch(`${item.name.vi ?? ""} ${item.name.en ?? ""}`, search),
  );
  const sections = menu.categories.map((c) => ({
    category: c,
    items: matching.filter((item) => item.category_id === c.id),
  }));

  return (
    <div className={cn("space-y-4", canEdit && LIST_ABOVE_BUTTON)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          label="Tìm món"
          placeholder="Tìm tên món"
          value={query}
          onValueChange={setQuery}
        />
        {canEdit ? (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setCategory({})}>
              <FolderPlus aria-hidden />
              Thêm nhóm
            </Button>
            <Button
              className={FLOATING_BUTTON}
              disabled={menu.categories.length === 0}
              onClick={() => setEditing({})}
            >
              <Plus aria-hidden />
              Thêm món
            </Button>
          </div>
        ) : null}
      </div>
      <Notice message={notice} />

      {menu.categories.length === 0 ? (
        <p className="panel p-6 text-sm text-muted-foreground">
          {canEdit
            ? "Chưa có nhóm món. Bấm “Thêm nhóm” (ví dụ Món chính, Đồ uống), rồi thêm món vào nhóm."
            : "Chưa có món nào trên thực đơn."}
        </p>
      ) : matching.length === 0 && search ? (
        <p className="panel p-6 text-sm text-muted-foreground">
          Không tìm thấy món nào có tên “{query.trim()}”.
        </p>
      ) : null}

      {sections.map(({ category: c, items }) =>
        search && items.length === 0 ? null : (
          <section
            key={c.id}
            aria-labelledby={`cat-${c.id}`}
            className="space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id={`cat-${c.id}`}
                className="flex flex-wrap items-center gap-2 font-display text-lg font-semibold"
              >
                {c.name.vi}
                {!c.is_active ? (
                  <StatusBadge label="Đang ẩn" tone="neutral" />
                ) : null}
                <span className="font-sans text-xs font-normal text-muted-foreground">
                  {translatedCount(c)}/{TRANSLATED.length} ngôn ngữ
                </span>
              </h2>
              {canEdit ? (
                <RowActions
                  label={c.name.vi ?? ""}
                  actions={[
                    { label: "Sửa nhóm", onSelect: () => setCategory(c) },
                    {
                      label: "Thêm món vào nhóm",
                      onSelect: () => setEditing({ category_id: c.id }),
                    },
                    {
                      label: "Xóa nhóm",
                      destructive: true,
                      onSelect: async () => {
                        const sure = await ask({
                          title: `Xóa nhóm "${c.name.vi}"?`,
                          text: "Chỉ xóa được nhóm không còn món nào.",
                          yes: "Xóa nhóm",
                          destructive: true,
                        });
                        if (sure) run(() => deleteMenuCategory(c.id));
                      },
                    },
                  ]}
                />
              ) : null}
            </div>
            <DataTable<MenuItem>
              rows={items}
              rowKey={(item) => item.id}
              empty="Nhóm này chưa có món."
              columns={[
                {
                  key: "name",
                  header: "Món",
                  phone: "title",
                  cell: (item) => (
                    <span className="flex items-center gap-3">
                      <span className="relative size-12 shrink-0 overflow-hidden rounded-md bg-muted">
                        {item.image_path ? (
                          // The 400 px copy from Storage.
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={menuImageUrl(item.image_path, 400)}
                            alt=""
                            loading="lazy"
                            className="absolute inset-0 size-full object-cover"
                          />
                        ) : (
                          <UtensilsCrossed
                            aria-hidden
                            className="absolute inset-0 m-auto size-5 text-muted-foreground/60"
                          />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-medium">
                          {item.name.vi}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {[
                            item.name.en,
                            `${translatedCount(item)}/${TRANSLATED.length} ngôn ngữ`,
                            ...item.tags.map((tag) => TAG_LABEL[tag]),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                    </span>
                  ),
                },
                {
                  key: "price",
                  header: "Giá",
                  align: "right",
                  phone: "value",
                  // The tables of the groups stand under each other: same columns.
                  className: "unstacked:w-32",
                  cell: (item) => <span>{formatVND(item.price)}</span>,
                },
                {
                  key: "status",
                  header: "Tình trạng",
                  phone: "meta",
                  className: "unstacked:w-64",
                  cell: (item) => (
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusBadge {...dishStatus(item)} />
                      {canHandle && item.is_active ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={pending}
                          onClick={() =>
                            run(() =>
                              setDishAvailable(item.id, !item.is_available),
                            )
                          }
                        >
                          {item.is_available ? "Báo hết món" : "Bán lại"}
                        </Button>
                      ) : null}
                    </span>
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
                        cell: (item: MenuItem) => (
                          <RowActions
                            label={item.name.vi ?? ""}
                            actions={[
                              {
                                label: "Sửa",
                                onSelect: () => setEditing(item),
                              },
                              {
                                label: "Xóa",
                                destructive: true,
                                onSelect: async () => {
                                  const sure = await ask({
                                    title: `Xóa món "${item.name.vi}"?`,
                                    text: "Khách không thấy món này nữa. Hết tạm thời thì bấm “Báo hết món”.",
                                    yes: "Xóa món",
                                    destructive: true,
                                  });
                                  if (!sure) return;
                                  run(async () => {
                                    const result = await deleteMenuItem(
                                      item.id,
                                    );
                                    if (result.ok && item.image_path) {
                                      void removeMenuImage(item.image_path);
                                    }
                                    return result;
                                  });
                                },
                              },
                            ]}
                          />
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </section>
        ),
      )}

      {editing ? (
        <MenuItemEditor
          defaults={editing}
          categories={menu.categories}
          items={menu.items}
          onClose={() => setEditing(null)}
          onDone={(message) => {
            setEditing(null);
            setNotice(message);
          }}
        />
      ) : null}
      {category ? (
        <MenuCategoryEditor
          defaults={category}
          onClose={() => setCategory(null)}
          onDone={(message) => {
            setCategory(null);
            setNotice(message);
          }}
        />
      ) : null}
    </div>
  );
}
