"use server";

import { updateTag } from "next/cache";

import type { FormState } from "@/app/(manager)/finance/actions";
import { managerClient } from "@/lib/auth";
import { PONDS_TAG } from "@/lib/cache";
import { requestIdOf } from "@/lib/finance/forms";
import { todayInResort } from "@/lib/finance/period";
import { formatDate } from "@/lib/format";
import { PONDS_NO_PERMISSION, pondsErrorMessage } from "@/lib/ponds/errors";
import {
  idOf,
  parseEnd,
  parseEntry,
  parsePond,
  parseStart,
  parseStocking,
} from "@/lib/ponds/forms";
import type { Database } from "@/types/database";

/**
 * Writes of the ponds (FR-N01 to FR-N10), for managers only. A form chooses the id of what it
 * adds, so that saving twice adds one (ADR 0010); an edit saves only over the version that
 * was on screen.
 */

const REFUSED: FormState = { message: PONDS_NO_PERMISSION };
const OUTDATED: FormState = {
  message:
    "Mục này đã thay đổi hoặc đã bị xóa từ lúc bạn mở. Tải lại trang để xem bản mới nhất.",
};

type DbError = { code?: string | null; message: string } | null;

/** The form's own earlier save, of which the answer was lost. */
const isAgain = (error: DbError, table: string) =>
  error?.code === "23505" && error.message.includes(`${table}_pkey`);

const done = (message: string, id?: string): FormState => {
  updateTag(PONDS_TAG);
  return { ok: true, message, id };
};

const versionOf = (form: FormData) => String(form.get("updated_at") ?? "");

export async function savePond(form: FormData): Promise<FormState> {
  const parsed = parsePond(form);
  if (parsed.errors) return { errors: parsed.errors };
  const supabase = await managerClient();
  if (!supabase) return REFUSED;
  const id = idOf(form, "id");
  if (id) {
    const { data, error } = await supabase
      .from("fish_ponds")
      .update(parsed.data)
      .eq("id", id)
      .eq("updated_at", versionOf(form))
      .select("id");
    if (error) return { message: pondsErrorMessage(error) };
    if (data.length !== 1) return OUTDATED;
    return done(`Đã lưu ${parsed.data.name}.`, id);
  }
  const { error } = await supabase
    .from("fish_ponds")
    .insert({ ...parsed.data, id: requestIdOf(form) ?? undefined });
  if (error && !isAgain(error, "fish_ponds")) {
    return { message: pondsErrorMessage(error) };
  }
  return done(`Đã thêm ${parsed.data.name}.`);
}

/** A pond without a crop is deleted; one with a past is only put out of use. */
export async function removePond(id: string): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return REFUSED;
  const { count, error: unknown } = await supabase
    .from("fish_crops")
    .select("id", { count: "exact", head: true })
    .eq("pond_id", id);
  if (unknown) return { message: pondsErrorMessage(unknown) };
  const { data, error } = count
    ? await supabase
        .from("fish_ponds")
        .update({ is_active: false })
        .eq("id", id)
        .select("id")
    : await supabase.from("fish_ponds").delete().eq("id", id).select("id");
  if (error) return { message: pondsErrorMessage(error) };
  if (data.length !== 1) return OUTDATED;
  return done(count ? "Đã ngưng dùng ao này." : "Đã xóa ao.");
}

export async function reusePond(id: string): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return REFUSED;
  const { data, error } = await supabase
    .from("fish_ponds")
    .update({ is_active: true })
    .eq("id", id)
    .select("id");
  if (error) return { message: pondsErrorMessage(error) };
  if (data.length !== 1) return OUTDATED;
  return done("Đã dùng lại ao này.");
}

export async function startCrop(form: FormData): Promise<FormState> {
  const parsed = parseStart(form, todayInResort());
  if (parsed.errors) return { errors: parsed.errors };
  const supabase = await managerClient();
  if (!supabase) return REFUSED;
  const id = requestIdOf(form) ?? undefined;
  const { data, error } = await supabase
    .from("fish_crops")
    .insert({ ...parsed.data, id })
    .select("id");
  if (error && !isAgain(error, "fish_crops")) {
    return { message: pondsErrorMessage(error) };
  }
  return done("Đã bắt đầu vụ nuôi.", data?.[0]?.id ?? id);
}

async function updateCrop(
  form: FormData,
  values: Database["public"]["Tables"]["fish_crops"]["Update"],
  message: string,
): Promise<FormState> {
  const id = idOf(form, "id");
  if (!id) return OUTDATED;
  const supabase = await managerClient();
  if (!supabase) return REFUSED;
  const { data, error } = await supabase
    .from("fish_crops")
    .update(values)
    .eq("id", id)
    .eq("updated_at", versionOf(form))
    .select("id");
  if (error) return { message: pondsErrorMessage(error) };
  if (data.length !== 1) return OUTDATED;
  return done(message, id);
}

/** The young fish come in, or what was said about them is put right. */
export async function saveStocking(form: FormData): Promise<FormState> {
  const parsed = parseStocking(form, todayInResort());
  if (parsed.errors) return { errors: parsed.errors };
  return updateCrop(form, parsed.data, "Đã lưu vụ nuôi.");
}

export async function endCrop(form: FormData): Promise<FormState> {
  const parsed = parseEnd(form, todayInResort());
  if (parsed.errors) return { errors: parsed.errors };
  return updateCrop(
    form,
    parsed.data,
    `Đã kết thúc vụ ngày ${formatDate(parsed.data.ended_on)}.`,
  );
}

export async function reopenCrop(form: FormData): Promise<FormState> {
  return updateCrop(form, { ended_on: null }, "Đã mở lại vụ nuôi.");
}

/** Deletes a crop with its whole log; the audit log keeps a copy of both. */
export async function deleteCrop(id: string): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return REFUSED;
  const { data, error } = await supabase
    .from("fish_crops")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return { message: pondsErrorMessage(error) };
  if (data.length !== 1) return OUTDATED;
  return done("Đã xóa vụ nuôi.");
}

export async function saveEntry(form: FormData): Promise<FormState> {
  const parsed = parseEntry(form, todayInResort());
  if (parsed.errors) return { errors: parsed.errors };
  const supabase = await managerClient();
  if (!supabase) return REFUSED;
  const id = idOf(form, "id");
  if (id) {
    const { data, error } = await supabase
      .from("fish_entries")
      .update(parsed.data)
      .eq("id", id)
      .eq("updated_at", versionOf(form))
      .select("id");
    if (error) return { message: pondsErrorMessage(error) };
    if (data.length !== 1) return OUTDATED;
    return done("Đã sửa nhật ký.", id);
  }
  const { error } = await supabase
    .from("fish_entries")
    .insert({ ...parsed.data, id: requestIdOf(form) ?? undefined });
  if (error && !isAgain(error, "fish_entries")) {
    return { message: pondsErrorMessage(error) };
  }
  return done("Đã ghi nhật ký.");
}

export async function deleteEntry(id: string): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return REFUSED;
  const { data, error } = await supabase
    .from("fish_entries")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return { message: pondsErrorMessage(error) };
  if (data.length !== 1) return OUTDATED;
  return done("Đã xóa khỏi nhật ký.");
}
