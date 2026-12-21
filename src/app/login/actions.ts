"use server";

import { redirect } from "next/navigation";

import {
  accountStatus,
  isMissingSchema,
  loginEmail,
  parseStaffSignUp,
  SETUP_MESSAGES,
  type AccountStatus,
  type NewStaff,
  type SignUpErrors,
} from "@/lib/staff";
import { createAdminClient } from "@/lib/supabase/admin";
import { isProtectedPath } from "@/lib/supabase/proxy";
import { createClient } from "@/lib/supabase/server";

export type SignInState = { error?: string; email?: string };

export async function signIn(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  // Shown again after an error the way it was typed.
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Vui lòng nhập tên đăng nhập và mật khẩu.", email };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: loginEmail(email),
    password,
  });

  if (error) {
    if (error.code === "email_not_confirmed") {
      return {
        error:
          "Tài khoản chưa được xác nhận email. Hãy nhờ quản lý tạo lại tài khoản trong màn hình Tài khoản (tài khoản tạo ở đó không cần xác nhận).",
        email,
      };
    }
    return { error: "Tên đăng nhập hoặc mật khẩu không đúng.", email };
  }

  // Only active staff (every role but guest) may use the console.
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active, requested_role")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError || !profile) {
    await supabase.auth.signOut();
    return {
      error: isMissingSchema(profileError)
        ? SETUP_MESSAGES.tables
        : "Không đọc được hồ sơ tài khoản. Hãy liên hệ quản lý.",
      email,
    };
  }

  const status = accountStatus(profile);
  if (status !== "active") {
    await supabase.auth.signOut();
    return { error: REFUSED[status], email };
  }

  // Only paths of the console itself, never another site.
  const next = String(formData.get("next") ?? "");
  redirect(isProtectedPath(next) ? next : "/dashboard");
}

const REFUSED: Record<Exclude<AccountStatus, "active">, string> = {
  pending:
    "Tài khoản đang chờ quản lý duyệt. Bạn sẽ đăng nhập được sau khi được duyệt.",
  locked: "Tài khoản này đã bị khóa.",
  no_access: "Tài khoản này chưa được cấp quyền nhân viên.",
};

export type SignUpState = {
  ok?: boolean;
  message?: string;
  errors?: SignUpErrors;
  values?: Partial<Omit<NewStaff, "password">>;
};

/**
 * Staff self sign-up (FR-A08). The account is confirmed at once (no email),
 * but keeps the guest role and cannot sign in until a manager approves the
 * requested role on the Staff screen.
 */
export async function signUp(
  _previous: SignUpState,
  formData: FormData,
): Promise<SignUpState> {
  const parsed = parseStaffSignUp(formData);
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
      ? { errors: { email: "Email này đã được đăng ký." }, values }
      : { message: "Không đăng ký được. Vui lòng thử lại sau.", values };
  }

  // The trigger made a guest profile; record the requested role for approval.
  const { error: profileError } = await admin
    .from("profiles")
    .update({
      full_name: values.full_name,
      phone: values.phone || null,
      requested_role: values.role,
    })
    .eq("id", created.user.id);

  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return {
      message: isMissingSchema(profileError)
        ? SETUP_MESSAGES.tables
        : "Không đăng ký được. Vui lòng thử lại sau.",
      values,
    };
  }

  return {
    ok: true,
    message:
      "Đăng ký thành công. Tài khoản đang chờ quản lý duyệt; sau khi được duyệt, bạn đăng nhập bằng email và mật khẩu vừa tạo.",
  };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
