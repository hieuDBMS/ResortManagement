"use client";

import { useState } from "react";

import { saveMenuCategory, translateDish } from "@/app/(manager)/menu/actions";
import {
  errorProps,
  Field,
  FormFooter,
  FormMessage,
  SlowNote,
} from "@/components/finance/fields";
import { RecordSheet } from "@/components/finance/record-sheet";
import { useSubmit } from "@/components/finance/use-submit";
import { CheckRow } from "@/components/inventory/item-editor";
import {
  TranslationFields,
  type TextsByLanguage,
} from "@/components/menu/translation-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TRANSLATED } from "@/lib/menu/languages";
import type { MenuCategory } from "@/lib/menu/types";
import { newRequestId } from "@/lib/request-id";

/** Adds or renames a group of dishes ("Món chính", "Đồ uống"). Mount it to open it. */
export function MenuCategoryEditor({
  defaults,
  onClose,
  onDone,
}: {
  defaults: Partial<MenuCategory>;
  onClose: () => void;
  onDone: (message?: string) => void;
}) {
  const [requestId] = useState(newRequestId);
  const [nameVi, setNameVi] = useState(defaults.name?.vi ?? "");
  const [texts, setTexts] = useState<TextsByLanguage>({
    name: { ...defaults.name },
    description: {},
  });
  const { state, pending, onSubmit, errors } = useSubmit(
    saveMenuCategory,
    (result) => onDone(result.message),
  );

  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title={defaults.id ? "Sửa nhóm món" : "Thêm nhóm món"}
    >
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex flex-1 flex-col gap-4 px-4"
      >
        <input type="hidden" name="id" value={defaults.id ?? ""} />
        <input type="hidden" name="request_id" value={requestId} />
        <Field id="name_vi" label="Tên nhóm" error={errors.name_vi}>
          <Input
            id="name_vi"
            name="name_vi"
            maxLength={80}
            placeholder="Ví dụ: Món đặc sản Tây Ninh"
            value={nameVi}
            onChange={(event) => setNameVi(event.target.value)}
            {...errorProps("name_vi", errors.name_vi)}
          />
        </Field>
        <TranslationFields
          texts={texts}
          onChange={setTexts}
          withDescription={false}
          onTranslate={async () => {
            const answer = await translateDish(nameVi, "");
            if (!answer.texts) return answer.message;
            const name = { ...texts.name };
            for (const { code } of TRANSLATED) {
              name[code] = answer.texts[code][0] ?? "";
            }
            setTexts({ ...texts, name });
            return "Đã dịch. Đọc lại rồi lưu.";
          }}
        />
        <Field id="sort_order" label="Thứ tự (nhỏ đứng trước)">
          <Input
            id="sort_order"
            name="sort_order"
            inputMode="numeric"
            defaultValue={defaults.sort_order ?? 100}
          />
        </Field>
        <CheckRow
          name="hidden"
          defaultChecked={defaults.is_active === false}
          label="Ẩn nhóm"
          hint="Khách không thấy nhóm này và các món trong nhóm."
        />
        <div aria-hidden className="-mt-4 flex-1" />
        <FormFooter>
          <FormMessage ok={state.ok} message={state.message} />
          <SlowNote pending={pending} />
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Đang lưu và dịch..." : "Lưu nhóm"}
          </Button>
        </FormFooter>
      </form>
    </RecordSheet>
  );
}
