"use server";

import { updateTag } from "next/cache";

import type { FormState } from "@/app/(manager)/finance/actions";
import { managerClient, orderHandlerClient } from "@/lib/auth";
import { MENU_TAG } from "@/lib/cache";
import { requestIdOf } from "@/lib/finance/forms";
import { isUnanswered } from "@/lib/supabase/unanswered";
import {
  parseMenuCategory,
  parseMenuItem,
  parseNewPlaces,
} from "@/lib/menu/forms";
import { TRANSLATED, type LanguageCode } from "@/lib/menu/languages";
import { notesInVietnamese, translateMenuTexts } from "@/lib/menu/translate";
import type { MenuText } from "@/lib/menu/types";

/**
 * Writes of the menu module (FR-Q01 to FR-Q12). The menu, tables and rooms are for
 * managers; sold out and pausing orders are for whoever handles orders. Every write
 * clears the guests' copy of the menu.
 */

const NO_PERMISSION: FormState = {
  message: "Chỉ quản lý được sửa thực đơn, bàn và phòng.",
};
const NOT_HANDLER: FormState = {
  message: "Chỉ quản lý và lễ tân làm được việc này.",
};
const NO_ANSWER =
  "Máy chủ dữ liệu chưa trả lời. Kiểm tra mạng rồi bấm lại: không bị ghi trùng.";

type DbError = { code?: string; message: string } | null;

function errorMessage(error: NonNullable<DbError>): string {
  if (isUnanswered(error)) return NO_ANSWER;
  if (error.code === "23503") {
    return "Đang được dùng nên chưa xóa được. Hãy ẩn thay vì xóa.";
  }
  if (error.code === "23505") return "Tên này đã có. Chọn tên khác.";
  if (error.code === "42501") return NO_PERMISSION.message!;
  return `Chưa lưu được: ${error.message}`;
}

/**
 * Fills the languages left empty with Gemini's translation of the Vietnamese. What the
 * manager typed or kept stays. `false` when no translation could be made.
 */
async function withTranslations(
  texts: MenuText[],
): Promise<{ texts: MenuText[]; translated: boolean }> {
  const missing = texts.some(
    (text) => text.vi && TRANSLATED.some(({ code }) => !text[code]),
  );
  if (!missing) return { texts, translated: true };
  const answer = await translateMenuTexts(texts.map((text) => text.vi ?? ""));
  if (!answer) return { texts, translated: false };
  return {
    translated: true,
    texts: texts.map((text, i) => {
      if (!text.vi) return text;
      const filled: MenuText = { ...text };
      for (const { code } of TRANSLATED) {
        if (!filled[code] && answer[code][i]?.trim()) {
          filled[code] = answer[code][i].trim().slice(0, 600);
        }
      }
      return filled;
    }),
  };
}

const UNTRANSLATED =
  " Chưa dịch được sang các ngôn ngữ khác (Gemini không trả lời): khách sẽ thấy tiếng Anh hoặc tiếng Việt. Mở lại và lưu để thử dịch lần nữa.";

// ------------------------------------------------------------------- Dishes

export async function saveMenuItem(formData: FormData): Promise<FormState> {
  const parsed = parseMenuItem(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;

  const { id, ...values } = parsed.data;
  // The names of the groups and choices are translated with the dish, in one call.
  const optionTexts = values.options.flatMap((group) => [
    group.name,
    ...group.choices.map((choice) => choice.name),
  ]);
  const {
    texts: [name, description, ...translatedOptions],
    translated,
  } = await withTranslations([values.name, values.description, ...optionTexts]);
  let next = 0;
  const options = values.options.map((group) => ({
    ...group,
    name: translatedOptions[next++],
    choices: group.choices.map((choice) => ({
      ...choice,
      name: translatedOptions[next++],
    })),
  }));
  const row = { ...values, name, description, options };
  const requestId = requestIdOf(formData);
  const { data, error } = await (
    id
      ? supabase.from("menu_items").update(row).eq("id", id)
      : supabase
          .from("menu_items")
          .upsert(
            { ...row, ...(requestId ? { id: requestId } : {}) },
            { onConflict: "id" },
          )
  )
    .select("id")
    .maybeSingle();
  if (error) return { message: errorMessage(error) };
  if (!data) return NO_PERMISSION;
  updateTag(MENU_TAG);
  return {
    ok: true,
    id: data.id,
    message: `Đã lưu "${name.vi}".${translated ? "" : UNTRANSLATED}`,
  };
}

/**
 * Translations for the form, before saving, so that the manager can read and change
 * them. Keyed by language: [name, description].
 */
export async function translateDish(
  name: string,
  description: string,
): Promise<{ texts?: Record<LanguageCode, string[]>; message?: string }> {
  if (!(await managerClient())) return NO_PERMISSION;
  const clean = [String(name ?? "").trim(), String(description ?? "").trim()];
  if (!clean[0]) return { message: "Nhập tên món bằng tiếng Việt trước." };
  const texts = await translateMenuTexts(clean.map((t) => t.slice(0, 600)));
  return texts
    ? { texts }
    : {
        message:
          "Chưa dịch được (Gemini không trả lời hoặc chưa có GEMINI_API_KEY). Bạn vẫn lưu được món.",
      };
}

export async function deleteMenuItem(id: string): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { error } = await supabase.from("menu_items").delete().eq("id", id);
  if (error) return { message: errorMessage(error) };
  updateTag(MENU_TAG);
  return {
    ok: true,
    message: "Đã xóa món. Các đơn cũ vẫn giữ tên và giá của món.",
  };
}

// ------------------------------------------------------------------- Categories

export async function saveMenuCategory(formData: FormData): Promise<FormState> {
  const parsed = parseMenuCategory(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { id, ...values } = parsed.data;
  const {
    texts: [name],
    translated,
  } = await withTranslations([values.name]);
  const row = { ...values, name };
  const requestId = requestIdOf(formData);
  const { data, error } = await (
    id
      ? supabase.from("menu_categories").update(row).eq("id", id)
      : supabase
          .from("menu_categories")
          .upsert(
            { ...row, ...(requestId ? { id: requestId } : {}) },
            { onConflict: "id" },
          )
  )
    .select("id")
    .maybeSingle();
  if (error) return { message: errorMessage(error) };
  if (!data) return NO_PERMISSION;
  updateTag(MENU_TAG);
  return {
    ok: true,
    id: data.id,
    message: `Đã lưu nhóm "${name.vi}".${translated ? "" : UNTRANSLATED}`,
  };
}

export async function deleteMenuCategory(id: string): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { error } = await supabase
    .from("menu_categories")
    .delete()
    .eq("id", id);
  if (error) {
    return {
      message:
        error.code === "23503"
          ? "Nhóm còn món nên chưa xóa được. Chuyển hoặc xóa các món trước, hoặc ẩn nhóm."
          : errorMessage(error),
    };
  }
  updateTag(MENU_TAG);
  return { ok: true, message: "Đã xóa nhóm." };
}

// ------------------------------------------------------------------- Kitchen

/** "Hết món" or back on: from the kitchen, without opening the dish. */
export async function setDishAvailable(
  id: string,
  available: boolean,
): Promise<FormState> {
  const supabase = await orderHandlerClient();
  if (!supabase) return NOT_HANDLER;
  const { error } = await supabase.rpc("set_menu_item_available", {
    p_id: id,
    p_available: available === true,
  });
  if (error) return { message: errorMessage(error) };
  updateTag(MENU_TAG);
  return { ok: true, message: available ? "Đã bán lại." : "Đã báo hết món." };
}

export async function setOrderingOpen(open: boolean): Promise<FormState> {
  const supabase = await orderHandlerClient();
  if (!supabase) return NOT_HANDLER;
  const { error } = await supabase.rpc("set_menu_ordering_open", {
    p_open: open === true,
  });
  if (error) return { message: errorMessage(error) };
  updateTag(MENU_TAG);
  return {
    ok: true,
    message: open
      ? "Đã mở nhận đơn."
      : "Đã tạm ngưng: khách thấy bếp không nhận đơn.",
  };
}

/** Guests' notes in Vietnamese for the ticket; {} when it cannot. */
export async function translateNotes(
  notes: string[],
): Promise<Record<string, string>> {
  if (!(await orderHandlerClient())) return {};
  const clean = [
    ...new Set(
      (Array.isArray(notes) ? notes : [])
        .map((note) => String(note).trim().slice(0, 300))
        .filter(Boolean),
    ),
  ].slice(0, 31);
  return clean.length > 0 ? notesInVietnamese(clean) : {};
}

// ------------------------------------------------------------------- Tables and rooms

export async function addPlaces(formData: FormData): Promise<FormState> {
  const parsed = parseNewPlaces(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { kind, labels } = parsed.data;
  // Saving again after a lost answer finds the ones already there.
  const { data, error } = await supabase
    .from("menu_places")
    .upsert(
      labels.map((label, i) => ({ kind, label, sort_order: i })),
      { onConflict: "kind,label", ignoreDuplicates: true },
    )
    .select("id");
  if (error) return { message: errorMessage(error) };
  updateTag(MENU_TAG);
  const added = data?.length ?? 0;
  const word = kind === "table" ? "bàn" : "phòng";
  return {
    ok: true,
    message:
      added === labels.length
        ? `Đã thêm ${added} ${word}.`
        : `Đã thêm ${added} ${word}; ${labels.length - added} ${word} đã có từ trước.`,
  };
}

export async function setPlaceActive(
  id: string,
  active: boolean,
): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { error } = await supabase
    .from("menu_places")
    .update({ is_active: active === true })
    .eq("id", id);
  if (error) return { message: errorMessage(error) };
  updateTag(MENU_TAG);
  return {
    ok: true,
    message: active ? "Mã QR dùng lại được." : "Đã khóa mã QR này.",
  };
}

/** A new code for a table or room: the printed one stops working at once. */
export async function renewPlaceCode(id: string): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { error } = await supabase
    .from("menu_places")
    .update({ token: crypto.randomUUID().replaceAll("-", "") })
    .eq("id", id);
  if (error) return { message: errorMessage(error) };
  updateTag(MENU_TAG);
  return {
    ok: true,
    message:
      "Đã đổi mã. In mã QR mới và thay mã cũ: mã cũ không dùng được nữa.",
  };
}

export async function deletePlace(id: string): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { error } = await supabase.from("menu_places").delete().eq("id", id);
  if (error) {
    return {
      message:
        error.code === "23503"
          ? "Đã có đơn từ bàn hoặc phòng này nên không xóa được. Hãy khóa mã thay vì xóa."
          : errorMessage(error),
    };
  }
  updateTag(MENU_TAG);
  return { ok: true, message: "Đã xóa." };
}
