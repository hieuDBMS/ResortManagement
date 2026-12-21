import type { UserRole } from "@/lib/domain";

/** Roles a manager can give a staff account (guests sign up themselves). */
export const STAFF_ROLES = [
  "manager",
  "director",
  "receptionist",
  "housekeeping",
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

/** Roles to ask for at sign-up. A manager creates a director (FR-A09). */
export const SIGN_UP_ROLES = STAFF_ROLES.filter((role) => role !== "director");

export const MIN_PASSWORD_LENGTH = 8;

export function isStaffRole(value: unknown): value is StaffRole {
  return STAFF_ROLES.includes(value as StaffRole);
}

/** True for a role that may use the manager console. */
export function canUseConsole(role: UserRole | null | undefined): boolean {
  return isStaffRole(role);
}

export type NewStaff = {
  full_name: string;
  email: string;
  phone: string;
  role: StaffRole;
  password: string;
};

export type NewStaffErrors = Partial<Record<keyof NewStaff, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Supabase signs in with an email. An account with only a name gets an address under
 * this domain, which is reserved: no mail can ever arrive there (FR-A10). Keep in
 * step with scripts/create-user.mjs.
 */
const NAME_DOMAIN = "@resort.internal";
const LOGIN_NAME = /^[a-z0-9][a-z0-9._-]{3,29}$/;

/** What was typed to sign in, as the email of the account: "dunghoa" or an email. */
export function loginEmail(typed: string): string {
  const text = typed.trim().toLowerCase();
  return LOGIN_NAME.test(text) ? text + NAME_DOMAIN : text;
}

/** The other way round, for showing it. */
export const loginName = (email: string): string =>
  email.endsWith(NAME_DOMAIN) ? email.slice(0, -NAME_DOMAIN.length) : email;

/** Reads and checks the "new staff account" form. */
export function parseNewStaff(
  formData: FormData,
):
  | { data: NewStaff; errors?: undefined }
  | { data?: undefined; errors: NewStaffErrors } {
  const read = (name: string) => String(formData.get(name) ?? "").trim();
  const full_name = read("full_name");
  const email = loginEmail(read("email"));
  const phone = read("phone");
  const role = read("role");
  const password = String(formData.get("password") ?? "");

  const errors: NewStaffErrors = {};
  if (!full_name) errors.full_name = "Nhập họ tên.";
  if (!EMAIL.test(email))
    errors.email = "Nhập email, hoặc tên đăng nhập từ 4 ký tự không dấu.";
  if (!isStaffRole(role)) errors.role = "Chọn vai trò.";
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Mật khẩu cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`;
  }

  if (Object.keys(errors).length > 0) return { errors };
  return {
    data: { full_name, email, phone, role: role as StaffRole, password },
  };
}

export type SignUpErrors = NewStaffErrors & { password_confirm?: string };

/**
 * Reads and checks the self sign-up form (FR-A08): the same fields as a
 * manager-created account, plus the password typed twice.
 */
export function parseStaffSignUp(
  formData: FormData,
):
  | { data: NewStaff; errors?: undefined }
  | { data?: undefined; errors: SignUpErrors } {
  const parsed = parseNewStaff(formData);
  const errors: SignUpErrors = { ...parsed.errors };
  if (!String(formData.get("email") ?? "").includes("@")) {
    errors.email = "Email không hợp lệ.";
  }
  if (formData.get("role") === "director") errors.role = "Chọn vai trò.";
  if (
    String(formData.get("password_confirm") ?? "") !== formData.get("password")
  ) {
    errors.password_confirm = "Hai mật khẩu không khớp.";
  }
  if (parsed.data && Object.keys(errors).length === 0) {
    return { data: parsed.data };
  }
  return { errors };
}

export type AccountStatus = "active" | "pending" | "locked" | "no_access";

/** What a signed-in account may do with the console. */
export function accountStatus(profile: {
  role: UserRole | null;
  is_active: boolean;
  requested_role?: UserRole | null;
}): AccountStatus {
  if (!profile.is_active) return "locked";
  if (canUseConsole(profile.role)) return "active";
  if (profile.requested_role) return "pending";
  return "no_access";
}

/** Shown when the server is not set up yet, instead of crashing the page. */
export const SETUP_MESSAGES = {
  secretKey:
    "Máy chủ chưa cấu hình SUPABASE_SECRET_KEY trong .env.local, nên chưa tạo được tài khoản. Hãy báo quản trị.",
  tables:
    "Database chưa được cài đặt: chưa chạy migration tạo bảng profiles. Hãy báo quản trị.",
};

/** True when a Supabase error means a table or function does not exist yet. */
export function isMissingSchema(
  error: { code?: string | null } | null | undefined,
): boolean {
  return ["PGRST202", "PGRST205", "42P01", "42883"].includes(error?.code ?? "");
}
