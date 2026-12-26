"use server";

import { updateTag } from "next/cache";

import { managerClient } from "@/lib/auth";
import { RECEIPTS_TAG } from "@/lib/cache";
import { financeErrorMessage, NO_PERMISSION } from "@/lib/finance/errors";
import { parseIds } from "@/lib/finance/forms";
import { isOwner, removeReceipt } from "@/lib/receipts/store";
import type { ReceiptOwner } from "@/lib/receipts/types";

/** Takes one picture away from a record (FR-F26). It goes to the bin of Drive. */
export async function removePicture(
  owner: ReceiptOwner,
  recordId: string,
  fileId: string,
): Promise<{ ok?: boolean; message?: string }> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  if (!isOwner(owner) || !parseIds([recordId, fileId])) {
    return { message: "Không rõ ảnh nào." };
  }
  const { error } = await removeReceipt(supabase, owner, recordId, fileId);
  if (error) return { message: financeErrorMessage(error) };
  updateTag(RECEIPTS_TAG);
  return { ok: true };
}
