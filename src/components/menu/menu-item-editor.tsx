"use client";

import { ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { saveMenuItem, translateDish } from "@/app/(manager)/menu/actions";
import {
  errorProps,
  Field,
  FormFooter,
  FormMessage,
  MoneyInput,
  NativeSelect,
  SlowNote,
} from "@/components/finance/fields";
import { RecordSheet } from "@/components/finance/record-sheet";
import { useSubmit } from "@/components/finance/use-submit";
import { CheckRow } from "@/components/inventory/item-editor";
import { MenuOptionsEditor } from "@/components/menu/menu-options-editor";
import {
  TranslationFields,
  type TextsByLanguage,
} from "@/components/menu/translation-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { menuImageUrl } from "@/lib/menu/images";
import { removeMenuImage, uploadMenuImage } from "@/lib/menu/image-upload";
import { TRANSLATED } from "@/lib/menu/languages";
import {
  MENU_TAGS,
  TAG_LABEL,
  type MenuCategory,
  type MenuItem,
} from "@/lib/menu/types";
import { newRequestId } from "@/lib/request-id";

/** Adds or changes a dish (FR-Q02). Mount it to open it. */
export function MenuItemEditor({
  defaults,
  categories,
  items,
  onClose,
  onDone,
}: {
  defaults: Partial<MenuItem>;
  categories: MenuCategory[];
  /** The other dishes, to copy their choices. */
  items: MenuItem[];
  onClose: () => void;
  onDone: (message?: string) => void;
}) {
  const [requestId] = useState(newRequestId);
  const itemId = defaults.id ?? requestId;
  const [file, setFile] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [nameVi, setNameVi] = useState(defaults.name?.vi ?? "");
  const [descriptionVi, setDescriptionVi] = useState(
    defaults.description?.vi ?? "",
  );
  const [texts, setTexts] = useState<TextsByLanguage>({
    name: { ...defaults.name },
    description: { ...defaults.description },
  });

  // The picture just chosen, shown before it is uploaded.
  const preview = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const oldImage = defaults.image_path ?? null;
  const { state, pending, onSubmit, errors } = useSubmit(
    async (formData) => {
      // The picture goes straight to Storage from this browser (NFR-12).
      if (file) {
        try {
          formData.set("image_path", await uploadMenuImage(file, itemId));
        } catch (error) {
          return {
            errors: { image: (error as Error).message },
          };
        }
      } else {
        formData.set("image_path", removeImage ? "" : (oldImage ?? ""));
      }
      const result = await saveMenuItem(formData);
      const newImage = formData.get("image_path");
      if (result.ok && oldImage && newImage !== oldImage) {
        void removeMenuImage(oldImage);
      }
      return result;
    },
    (result) => onDone(result.message),
  );

  const shownImage =
    preview ?? (oldImage && !removeImage ? menuImageUrl(oldImage, 800) : null);

  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title={defaults.id ? "Sửa món" : "Thêm món"}
      description="Viết bằng tiếng Việt; các ngôn ngữ khác được dịch tự động."
    >
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex flex-1 flex-col gap-4 px-4"
      >
        <input type="hidden" name="id" value={defaults.id ?? ""} />
        <input type="hidden" name="request_id" value={requestId} />

        <Field id="image" label="Ảnh món" error={errors.image}>
          <div className="space-y-2">
            <div className="relative aspect-[4/3] overflow-hidden rounded-lg border bg-muted">
              {shownImage ? (
                // A local preview or the 800 px copy: no image work on the server.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={shownImage}
                  alt=""
                  className="absolute inset-0 size-full object-cover"
                />
              ) : (
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-sm text-muted-foreground">
                  <ImagePlus className="size-6" aria-hidden />
                  Ảnh ngang, rõ nét, ít nhất 600 điểm ảnh
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" asChild>
                <label className="cursor-pointer">
                  <ImagePlus aria-hidden />
                  {shownImage ? "Đổi ảnh" : "Chọn ảnh"}
                  <input
                    id="image"
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    {...errorProps("image", errors.image)}
                    onChange={(event) => {
                      setFile(event.target.files?.[0] ?? null);
                      setRemoveImage(false);
                    }}
                  />
                </label>
              </Button>
              {shownImage ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setFile(null);
                    setRemoveImage(true);
                  }}
                >
                  <Trash2 aria-hidden />
                  Bỏ ảnh
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              Ảnh được cắt khung 4:3 và thu gọn ngay trên máy này trước khi tải
              lên.
            </p>
          </div>
        </Field>

        <Field id="name_vi" label="Tên món" error={errors.name_vi}>
          <Input
            id="name_vi"
            name="name_vi"
            maxLength={120}
            placeholder="Ví dụ: Bánh canh Trảng Bàng"
            value={nameVi}
            onChange={(event) => setNameVi(event.target.value)}
            {...errorProps("name_vi", errors.name_vi)}
          />
        </Field>
        <Field id="description_vi" label="Mô tả">
          <Textarea
            id="description_vi"
            name="description_vi"
            rows={3}
            maxLength={600}
            placeholder="Nguyên liệu, cách làm, khẩu vị: một hai câu."
            value={descriptionVi}
            onChange={(event) => setDescriptionVi(event.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field id="category_id" label="Nhóm món" error={errors.category_id}>
            <NativeSelect
              id="category_id"
              name="category_id"
              defaultValue={defaults.category_id ?? categories[0]?.id ?? ""}
              placeholder="Chọn nhóm"
              options={categories.map((c) => ({
                value: c.id,
                label: c.name.vi ?? "",
              }))}
              {...errorProps("category_id", errors.category_id)}
            />
          </Field>
          <Field id="price" label="Giá (đồng)" error={errors.price}>
            <MoneyInput
              id="price"
              name="price"
              defaultValue={defaults.price ?? null}
              {...errorProps("price", errors.price)}
            />
          </Field>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Nhãn cho khách</legend>
          <div className="flex flex-wrap gap-2">
            {MENU_TAGS.map((tag) => (
              <label
                key={tag}
                className="flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm has-checked:border-primary has-checked:bg-accent pointer-coarse:min-h-11"
              >
                <input
                  type="checkbox"
                  name="tags"
                  value={tag}
                  defaultChecked={defaults.tags?.includes(tag)}
                  className="size-4 accent-primary"
                />
                {TAG_LABEL[tag]}
              </label>
            ))}
          </div>
        </fieldset>

        <MenuOptionsEditor
          defaultValue={defaults.options ?? []}
          otherItems={items.filter((item) => item.id !== defaults.id)}
          error={errors.options}
        />

        <TranslationFields
          texts={texts}
          onChange={setTexts}
          withDescription
          onTranslate={async () => {
            const answer = await translateDish(nameVi, descriptionVi);
            if (!answer.texts) return answer.message;
            const name = { ...texts.name };
            const description = { ...texts.description };
            for (const { code } of TRANSLATED) {
              name[code] = answer.texts[code][0] ?? "";
              description[code] = answer.texts[code][1] ?? "";
            }
            setTexts({ name, description });
            return "Đã dịch. Đọc lại rồi lưu.";
          }}
        />

        <div className="grid gap-2 sm:grid-cols-2">
          <CheckRow
            name="sold_out"
            defaultChecked={defaults.is_available === false}
            label="Hết món"
            hint="Khách vẫn thấy món nhưng không gọi được."
          />
          <CheckRow
            name="hidden"
            defaultChecked={defaults.is_active === false}
            label="Ẩn khỏi thực đơn"
            hint="Khách không thấy món này."
          />
        </div>
        <Field id="sort_order" label="Thứ tự trong nhóm (nhỏ đứng trước)">
          <Input
            id="sort_order"
            name="sort_order"
            inputMode="numeric"
            defaultValue={defaults.sort_order ?? 100}
          />
        </Field>

        <div aria-hidden className="-mt-4 flex-1" />
        <FormFooter>
          <FormMessage ok={state.ok} message={state.message} />
          <SlowNote pending={pending} />
          <Button type="submit" className="w-full" disabled={pending}>
            {pending
              ? file
                ? "Đang tải ảnh và lưu..."
                : "Đang lưu và dịch..."
              : defaults.id
                ? "Lưu thay đổi"
                : "Thêm món"}
          </Button>
        </FormFooter>
      </form>
    </RecordSheet>
  );
}
