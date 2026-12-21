// Creates a confirmed staff account (no confirmation email) and sets its role.
// Use it for the first manager; after that, managers add staff on /staff.
//
//   npm run user:create -- --email quanly@resort.vn --password "MatKhau123" --role manager --name "Nguyễn Văn A"
//
// --email also takes a plain sign-in name, e.g. "dunghoa".
// Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY from .env.local.

import { parseArgs } from "node:util";

import { createClient } from "@supabase/supabase-js";

const ROLES = ["manager", "director", "receptionist", "housekeeping"];
const MIN_PASSWORD_LENGTH = 8;
/** The same as loginEmail() in src/lib/staff.ts. */
const NAME_DOMAIN = "@resort.internal";
const LOGIN_NAME = /^[a-z0-9][a-z0-9._-]{3,29}$/;

function fail(message) {
  console.error(`Lỗi: ${message}`);
  process.exit(1);
}

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    password: { type: "string" },
    role: { type: "string", default: "manager" },
    name: { type: "string", default: "" },
    phone: { type: "string", default: "" },
  },
});

const typed = values.email?.trim().toLowerCase();
if (!typed) fail("thiếu --email");
const email = LOGIN_NAME.test(typed) ? typed + NAME_DOMAIN : typed;
if (!values.password || values.password.length < MIN_PASSWORD_LENGTH) {
  fail(`--password cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự`);
}
if (!ROLES.includes(values.role)) fail(`--role phải là: ${ROLES.join(", ")}`);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !secretKey) {
  fail(
    "thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SECRET_KEY trong .env.local",
  );
}

const supabase = createClient(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data, error } = await supabase.auth.admin.createUser({
  email,
  password: values.password,
  email_confirm: true,
  user_metadata: { full_name: values.name },
});
if (error) fail(`không tạo được tài khoản: ${error.message}`);

const { error: profileError } = await supabase
  .from("profiles")
  .update({
    role: values.role,
    full_name: values.name,
    phone: values.phone || null,
  })
  .eq("id", data.user.id);

if (profileError) {
  await supabase.auth.admin.deleteUser(data.user.id);
  fail(
    `không lưu được vai trò (đã chạy migration profiles chưa?): ${profileError.message}`,
  );
}

console.log(
  `Đã tạo tài khoản ${typed} với vai trò ${values.role}. Có thể đăng nhập ngay.`,
);
