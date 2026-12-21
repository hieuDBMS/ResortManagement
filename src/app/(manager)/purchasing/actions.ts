"use server";

import { updateTag } from "next/cache";

import type { FormState } from "@/app/(manager)/finance/actions";
import { approverClient } from "@/lib/auth";
import { PURCHASING_TAG } from "@/lib/cache";
import { requestIdOf } from "@/lib/finance/forms";
import {
  PURCHASING_NO_PERMISSION,
  purchasingErrorMessage,
} from "@/lib/purchasing/errors";
import { parseRequest } from "@/lib/purchasing/forms";
import type { PurchaseStatus } from "@/lib/purchasing/types";
import { createClient } from "@/lib/supabase/server";

/**
 * Writes of purchase requests (FR-P01, FR-P03), with the caller's own session.
 * Row level security lets staff write their own requests and managers all of
 * them; a trigger lets only managers and directors decide (ADR 0015, ADR 0019).
 */

/** Somebody else, or an earlier try of the same save, was first. */
const OUTDATED: FormState = {
  message:
    "Đề xuất này đã thay đổi hoặc đã bị xóa từ lúc bạn mở. Tải lại trang để xem bản mới nhất.",
};

export async function saveRequest(formData: FormData): Promise<FormState> {
  const parsed = parseRequest(String(formData.get("request") ?? ""));
  if (parsed.errors) return { errors: parsed.errors };
  const { id, version, ...values } = parsed.data;
  const supabase = await createClient();

  if (id) {
    if (version === null) return OUTDATED;
    const { data, error } = await supabase
      .from("purchase_requests")
      .update({ ...values, status: "pending" })
      .eq("id", id)
      .eq("version", version)
      .select("id");
    if (error) return { message: purchasingErrorMessage(error) };
    updateTag(PURCHASING_TAG);
    if (data.length !== 1) return OUTDATED;
    return { ok: true, id, message: "Đã lưu và gửi lại để duyệt." };
  }

  const requestId = requestIdOf(formData);
  const { data, error } = await supabase
    .from("purchase_requests")
    .insert({ ...values, ...(requestId ? { id: requestId } : {}) })
    .select("id");
  if (error) {
    // The form chose the id, so this is our own earlier save (ADR 0010).
    const again =
      requestId &&
      error.code === "23505" &&
      error.message.includes("purchase_requests_pkey");
    if (!again) return { message: purchasingErrorMessage(error) };
  }
  updateTag(PURCHASING_TAG);
  return {
    ok: true,
    id: data?.[0]?.id ?? requestId ?? undefined,
    message: "Đã gửi đề xuất.",
  };
}

const DECIDED: Record<PurchaseStatus, string> = {
  approved: "Đã duyệt đề xuất.",
  rejected: "Đã từ chối đề xuất.",
  pending: "Đã bỏ duyệt, đề xuất trở lại chờ duyệt.",
};

/**
 * Approves, rejects, or takes a decision back. `version` is the one on the
 * approver's screen: a request that changed meanwhile is not decided.
 */
export async function decideRequest(
  id: string,
  version: number,
  status: PurchaseStatus,
  note = "",
): Promise<FormState> {
  if (!Object.hasOwn(DECIDED, status)) return OUTDATED;
  const decision_note = String(note).trim().slice(0, 500) || null;
  if (status === "rejected" && !decision_note) {
    return { message: "Ghi lý do từ chối." };
  }
  const supabase = await approverClient();
  if (!supabase) return { message: PURCHASING_NO_PERMISSION };
  const { data, error } = await supabase
    .from("purchase_requests")
    .update({ status, decision_note })
    .eq("id", id)
    .eq("version", version)
    .select("id");
  if (error) return { message: purchasingErrorMessage(error) };
  updateTag(PURCHASING_TAG);
  if (data.length !== 1) return OUTDATED;
  return { ok: true, id, message: DECIDED[status] };
}

/** Deletes a request for good; the audit log keeps a copy. */
export async function deleteRequest(id: string): Promise<FormState> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_requests")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return { message: purchasingErrorMessage(error) };
  updateTag(PURCHASING_TAG);
  if (data.length !== 1) {
    return { message: "Không xóa được: đề xuất đã duyệt hoặc không còn nữa." };
  }
  return { ok: true, message: "Đã xóa đề xuất." };
}
