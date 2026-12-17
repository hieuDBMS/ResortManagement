// End-to-end check of staff sign-up and approval (FR-A06, FR-A07, FR-A08)
// against a real Supabase project: auth without email confirmation, row
// level security and the profiles triggers. It creates throw-away accounts
// (e2e-*@example.com) and deletes them at the end, even when a check fails.
//
//   npm run test:e2e
//
// Needs the migrations applied and NEXT_PUBLIC_SUPABASE_URL,
// NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY in .env.local.

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !publishableKey || !secretKey) {
  console.error(
    "Thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY hoặc SUPABASE_SECRET_KEY trong .env.local",
  );
  process.exit(1);
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, secretKey, options);
const run = Date.now().toString(36);
const password = "E2e-matkhau-123";
const created = [];
let failures = 0;

function check(name, ok, detail = "") {
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  (${detail})`}`,
  );
  if (!ok) failures += 1;
}

/** Same steps as createStaffAccount / user:create: confirmed, role set. */
async function createStaff(label, role) {
  const email = `e2e-${run}-${label}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `E2E ${label}` },
  });
  if (error) throw new Error(`createUser ${label}: ${error.message}`);
  created.push(data.user.id);
  const { error: profileError } = await admin
    .from("profiles")
    .update({ role })
    .eq("id", data.user.id);
  if (profileError)
    throw new Error(`set role ${label}: ${profileError.message}`);
  return { id: data.user.id, email };
}

/** Same steps as the signUp Server Action: confirmed, guest, role requested. */
async function selfSignUp(label, requestedRole) {
  const email = `e2e-${run}-${label}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `E2E ${label}` },
  });
  if (error) throw new Error(`sign-up ${label}: ${error.message}`);
  created.push(data.user.id);
  const { error: profileError } = await admin
    .from("profiles")
    .update({ requested_role: requestedRole })
    .eq("id", data.user.id);
  if (profileError) throw new Error(`request role: ${profileError.message}`);
  return { id: data.user.id, email };
}

async function signIn(email) {
  const client = createClient(url, publishableKey, options);
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  return { client, data, error };
}

async function profileOf(id) {
  const { data } = await admin
    .from("profiles")
    .select("role, requested_role, is_active")
    .eq("id", id)
    .single();
  return data;
}

try {
  const manager = await createStaff("manager", "manager");
  const receptionist = await createStaff("receptionist", "receptionist");
  const applicant = await selfSignUp("applicant", "housekeeping");

  // 1. Sign-up needs no email confirmation, but grants no access yet.
  const pending = await signIn(applicant.email);
  check(
    "Tài khoản tự đăng ký đăng nhập Supabase được mà không cần xác nhận email",
    !pending.error,
    pending.error?.message,
  );
  const p0 = await profileOf(applicant.id);
  check(
    "Tài khoản chờ duyệt có role = guest, requested_role = housekeeping",
    p0?.role === "guest" && p0?.requested_role === "housekeeping",
    JSON.stringify(p0),
  );
  const { data: pendingIsStaff } = await pending.client.rpc("is_staff");
  check(
    "Tài khoản chờ duyệt: is_staff() = false",
    pendingIsStaff === false,
    String(pendingIsStaff),
  );

  // 2. The applicant cannot grant itself a role.
  const selfPromote = await pending.client
    .from("profiles")
    .update({ role: "manager" })
    .eq("id", applicant.id);
  check(
    "Tài khoản chờ duyệt KHÔNG tự đổi role thành manager được",
    Boolean(selfPromote.error) &&
      (await profileOf(applicant.id))?.role === "guest",
    selfPromote.error?.message ?? "không có lỗi",
  );
  const selfRequest = await pending.client
    .from("profiles")
    .update({ requested_role: "manager" })
    .eq("id", applicant.id);
  check(
    "Tài khoản chờ duyệt KHÔNG tự đổi requested_role được",
    Boolean(selfRequest.error),
    selfRequest.error?.message ?? "không có lỗi",
  );
  const { data: seenByApplicant } = await pending.client
    .from("profiles")
    .select("id");
  check(
    "Tài khoản chờ duyệt chỉ đọc được hồ sơ của chính mình",
    seenByApplicant?.length === 1 && seenByApplicant[0].id === applicant.id,
    `${seenByApplicant?.length} hồ sơ`,
  );

  // 3. Other staff cannot approve.
  const rec = await signIn(receptionist.email);
  const recApprove = await rec.client
    .from("profiles")
    .update({ role: "housekeeping", requested_role: null })
    .eq("id", applicant.id)
    .select("id");
  check(
    "Lễ tân KHÔNG duyệt được",
    (recApprove.data ?? []).length === 0 &&
      (await profileOf(applicant.id))?.role === "guest",
    recApprove.error?.message ?? "",
  );

  // 4. A manager sees the request and approves it (as approveSignUp does).
  const mgr = await signIn(manager.email);
  check("Quản lý đăng nhập được", !mgr.error, mgr.error?.message);
  const { data: isManager } = await mgr.client.rpc("is_manager");
  check("Quản lý: is_manager() = true", isManager === true, String(isManager));
  const { data: queue } = await mgr.client
    .from("profiles")
    .select("id, requested_role")
    .eq("role", "guest")
    .not("requested_role", "is", null);
  check(
    "Quản lý thấy yêu cầu trong danh sách chờ duyệt",
    (queue ?? []).some((row) => row.id === applicant.id),
  );
  const approve = await mgr.client
    .from("profiles")
    .update({ role: "housekeeping", requested_role: null })
    .eq("id", applicant.id)
    .select("id");
  check(
    "Quản lý duyệt được (đúng 1 dòng)",
    !approve.error && approve.data?.length === 1,
    approve.error?.message,
  );

  const approved = await signIn(applicant.email);
  const { data: approvedIsStaff } = await approved.client.rpc("is_staff");
  check(
    "Sau khi duyệt: is_staff() = true",
    approvedIsStaff === true,
    String(approvedIsStaff),
  );

  // 5. A manager cannot change their own role (no lock-out of the last manager).
  const selfDemote = await mgr.client
    .from("profiles")
    .update({ role: "receptionist" })
    .eq("id", manager.id);
  check(
    "Quản lý KHÔNG tự đổi role của mình được",
    Boolean(selfDemote.error) &&
      (await profileOf(manager.id))?.role === "manager",
    selfDemote.error?.message ?? "không có lỗi",
  );

  // 6. Rejecting deletes the account and its profile.
  const rejected = await selfSignUp("rejected", "manager");
  await admin.auth.admin.deleteUser(rejected.id);
  created.splice(created.indexOf(rejected.id), 1);
  const { data: gone } = await admin
    .from("profiles")
    .select("id")
    .eq("id", rejected.id);
  check(
    "Từ chối: xóa tài khoản thì hồ sơ cũng bị xóa",
    (gone ?? []).length === 0,
  );
  const afterReject = await signIn(rejected.email);
  check("Từ chối: không đăng nhập được nữa", Boolean(afterReject.error));
} catch (error) {
  failures += 1;
  console.error(`LỖI  ${error.message}`);
} finally {
  for (const id of created) await admin.auth.admin.deleteUser(id);
  console.log(`\nĐã xóa ${created.length} tài khoản test.`);
}

console.log(
  failures === 0
    ? "Tất cả kiểm tra đều đạt."
    : `${failures} kiểm tra KHÔNG đạt.`,
);
process.exit(failures === 0 ? 0 : 1);
