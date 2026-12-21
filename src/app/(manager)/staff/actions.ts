"use server";

import { revalidatePath } from "next/cache";

import {
  isMissingSchema,
  parseNewStaff,
  SETUP_MESSAGES,
  type NewStaff,
  type NewStaffErrors,
} from "@/lib/staff";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type CreateStaffState = {
  ok?: boolean;
  message?: string;
  errors?: NewStaffErrors;
  values?: Partial<Omit<NewStaff, "password">>;
};

/**
 * A manager creates a staff account (FR-A06). The account is confirmed on
 * creation, so the new user can sign in at once without an email step.
 */
export async function createStaffAccount(
  _previous: CreateStaffState,
  formData: FormData,
): Promise<CreateStaffState> {
  const supabase = await createClient();
  const { data: isManager, error: roleError } = await supabase.rpc(
    "is_manager",
    undefined,
    { get: true },
  );
  if (roleError || isManager !== true) {
    return {
      message: isMissingSchema(roleError)
        ? SETUP_MESSAGES.tables
        : "Chỉ quản lý mới được tạo tài khoản nhân viên.",
    };
  }

  const parsed = parseNewStaff(formData);
  if (parsed.errors) {
    return {
      errors: parsed.errors,
      values: {
        full_name: String(formData.get("full_name") ?? ""),
        email: String(formData.get("email") ?? ""),
        phone: String(formData.get("phone") ?? ""),
        role: String(formData.get("role") ?? "") as NewStaff["role"],
      },
    };
  }

  const { password, ...values } = parsed.data;
  const admin = createAdminClient();
  if (!admin) return { message: SETUP_MESSAGES.secretKey, values };

  const { data: created, error: createError } =
    await admin.auth.admin.createUser({
      email: values.email,
      password,
      email_confirm: true,
      user_metadata: { full_name: values.full_name },
    });

  if (createError || !created.user) {
    const exists =
      createError?.code === "email_exists" ||
      createError?.code === "user_already_exists";
    return exists
      ? {
          errors: { email: "Email hoặc tên đăng nhập này đã có tài khoản." },
          values,
        }
      : {
          message: `Không tạo được tài khoản: ${createError?.message ?? "lỗi không rõ"}.`,
          values,
        };
  }

  // The trigger made a guest profile; give it the chosen role and details.
  const { error: profileError } = await admin
    .from("profiles")
    .update({
      role: values.role,
      full_name: values.full_name,
      phone: values.phone || null,
    })
    .eq("id", created.user.id);

  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return {
      message: `Không lưu được vai trò: ${profileError.message}.`,
      values,
    };
  }

  revalidatePath("/staff");
  return {
    ok: true,
    message: `Đã tạo tài khoản cho ${values.full_name}. Người này có thể đăng nhập ngay.`,
  };
}

export type ReviewState = { ok?: boolean; message?: string };

const NOT_PENDING: ReviewState = {
  message:
    "Không tìm thấy yêu cầu đang chờ duyệt, hoặc bạn không phải quản lý.",
};

/** Reads a pending sign-up, if the caller is a manager and it is still pending. */
async function findPendingSignUp(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  const { data: isManager } = await supabase.rpc("is_manager", undefined, {
    get: true,
  });
  if (isManager !== true || !id) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, role, requested_role")
    .eq("id", id)
    .maybeSingle();
  if (!profile || profile.role !== "guest" || !profile.requested_role) {
    return null;
  }
  return { supabase, profile };
}

/**
 * A manager approves a self sign-up (FR-A08): the requested role becomes the
 * account's role. Runs with the manager's own session, so RLS and the
 * profiles trigger check it too.
 */
export async function approveSignUp(
  _previous: ReviewState,
  formData: FormData,
): Promise<ReviewState> {
  const found = await findPendingSignUp(formData);
  const role = found?.profile.requested_role;
  if (!found || !role) return NOT_PENDING;

  const { data, error } = await found.supabase
    .from("profiles")
    .update({ role, requested_role: null })
    .eq("id", found.profile.id)
    .select("id");

  // RLS can turn an update into a no-op without an error, so count the rows.
  if (error || !data || data.length !== 1) {
    return { message: "Không duyệt được. Vui lòng thử lại." };
  }

  revalidatePath("/staff");
  return { ok: true, message: `Đã duyệt ${found.profile.email}.` };
}

/** A manager rejects a self sign-up; the account is deleted (FR-A08). */
export async function rejectSignUp(
  _previous: ReviewState,
  formData: FormData,
): Promise<ReviewState> {
  const found = await findPendingSignUp(formData);
  if (!found) return NOT_PENDING;

  const admin = createAdminClient();
  if (!admin) return { message: SETUP_MESSAGES.secretKey };

  const { error } = await admin.auth.admin.deleteUser(found.profile.id);
  if (error) return { message: "Không từ chối được. Vui lòng thử lại." };

  revalidatePath("/staff");
  return { ok: true, message: `Đã từ chối và xóa ${found.profile.email}.` };
}
