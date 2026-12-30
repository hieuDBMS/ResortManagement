// End-to-end check of incomes, expenses, approvals,
// cancelling, reports, fund balances, audit log and row level security
// (FR-F03, FR-F06, FR-F07, FR-E02, FR-E04, FR-E05, FR-D05,
// NFR-07) against the real Supabase project in .env.local.
//
//   npm run test:e2e:finance
//
// Every write goes through the API with a signed-in user's session, the way
// the app's Server Actions do, so RLS, triggers and constraints run for real.
// Test documents are dated in January 2001 (numbers PT/PC-0101-NNNN), a
// month no real document uses. At the end — also when a check fails — the
// script deletes every test document, its audit rows, the 0101 number
// counters and the throw-away accounts (e2e-*@example.com), then checks
// that nothing is left.
//
// Needs the migrations applied (npm run db:push) and NEXT_PUBLIC_SUPABASE_URL,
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

// The test month: nothing real is dated here, so totals and numbers are ours.
const FROM = "2001-01-01";
const TO = "2001-01-31";
const D = (day) => `2001-01-${String(day).padStart(2, "0")}`;
const PERIOD = "0101";

const users = [];
let failures = 0;
let checks = 0;

function check(name, ok, detail = "") {
  checks += 1;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  (${detail})`}`,
  );
  if (!ok) failures += 1;
}

const show = (value) => JSON.stringify(value);

async function createStaff(label, role) {
  const email = `e2e-${run}-${label}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `E2E ${label}` },
  });
  if (error) throw new Error(`createUser ${label}: ${error.message}`);
  users.push(data.user.id);
  const { error: roleError } = await admin
    .from("profiles")
    .update({ role })
    .eq("id", data.user.id);
  if (roleError) throw new Error(`set role ${label}: ${roleError.message}`);
  const client = createClient(url, publishableKey, options);
  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) throw new Error(`sign in ${label}: ${signInError.message}`);
  return { id: data.user.id, client };
}

async function one(client, table, id, columns = "*") {
  const { data, error } = await client
    .from(table)
    .select(columns)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`read ${table}: ${error.message}`);
  return data;
}

const byName = (rows, name) => {
  const row = rows.find((r) => r.name === name);
  if (!row) throw new Error(`Không thấy "${name}" trong danh mục`);
  return row.id;
};

async function balances() {
  const { data, error } = await admin
    .from("money_account_balances")
    .select("id, balance, total_in, total_out");
  if (error) throw new Error(`balances: ${error.message}`);
  return Object.fromEntries(data.map((row) => [row.id, row]));
}

// ---------------------------------------------------------------- Cleanup

/** Documents the test itself deleted; their audit rows must go too. */
const deletedIds = [];

async function cleanup() {
  console.log("\n--- Dọn dữ liệu test ---");
  const ids = { incomes: [], expenses: [] };
  const dateColumn = {
    incomes: "income_date",
    expenses: "expense_date",
  };
  for (const table of Object.keys(ids)) {
    const { data, error } = await admin
      .from(table)
      .select("id")
      .gte(dateColumn[table], FROM)
      .lte(dateColumn[table], TO);
    if (error) console.log(`  ! đọc ${table}: ${error.message}`);
    ids[table] = (data ?? []).map((row) => row.id);
  }
  for (const table of ["incomes", "expenses"]) {
    if (ids[table].length === 0) continue;
    const { error } = await admin.from(table).delete().in("id", ids[table]);
    console.log(
      error
        ? `  ! xóa ${table}: ${error.message}`
        : `  đã xóa ${ids[table].length} ${table}`,
    );
  }
  const all = [...ids.incomes, ...ids.expenses, ...deletedIds];
  if (all.length > 0) {
    const { error } = await admin.from("audit_log").delete().in("row_id", all);
    console.log(
      error
        ? `  ! xóa audit_log: ${error.message}`
        : "  đã xóa nhật ký của chúng",
    );
  }
  const { error: counterError } = await admin
    .from("doc_counters")
    .delete()
    .eq("period", PERIOD);
  console.log(
    counterError
      ? `  ! xóa doc_counters: ${counterError.message}`
      : `  đã xóa bộ đếm số chứng từ kỳ ${PERIOD}`,
  );
  for (const id of users) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) console.log(`  ! xóa tài khoản ${id}: ${error.message}`);
  }
  console.log(`  đã xóa ${users.length} tài khoản tạm`);

  // Nothing may be left behind.
  let left = 0;
  for (const table of Object.keys(ids)) {
    const { count } = await admin
      .from(table)
      .select("id", { count: "exact", head: true })
      .gte(dateColumn[table], FROM)
      .lte(dateColumn[table], TO);
    left += count ?? 0;
  }
  if (all.length > 0) {
    const { count } = await admin
      .from("audit_log")
      .select("id", { count: "exact", head: true })
      .in("row_id", all);
    left += count ?? 0;
  }
  const { count: profilesLeft } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .like("email", `e2e-${run}-%`);
  left += profilesLeft ?? 0;
  check(
    "Dọn sạch: không còn dữ liệu test nào trên Supabase",
    left === 0,
    `${left} dòng còn lại`,
  );
}

// ---------------------------------------------------------------- Checks

try {
  const before = await balances();
  const manager = await createStaff("manager", "manager");
  const receptionist = await createStaff("receptionist", "receptionist");
  const housekeeping = await createStaff("housekeeping", "housekeeping");
  const m = manager.client;
  const r = receptionist.client;
  const h = housekeeping.client;

  // Catalogues (same reads as loadCatalogs).
  const [incomeCats, expenseCats, departments, methods, accounts, settings] =
    await Promise.all([
      m.from("income_categories").select("id, name").eq("book", "resort"),
      m.from("expense_categories").select("id, name").eq("book", "resort"),
      m.from("departments").select("id, name"),
      m.from("payment_methods").select("id, name, default_account_id"),
      m.from("money_accounts").select("id, name").eq("book", "resort"),
      m.from("app_settings").select("approval_threshold").maybeSingle(),
    ]);
  const threshold = Number(settings.data?.approval_threshold);
  check(
    "Danh mục tài chính đọc được (nguồn thu, hạng mục chi, bộ phận, phương thức, quỹ, ngưỡng duyệt)",
    incomeCats.data?.length > 0 &&
      expenseCats.data?.length > 0 &&
      departments.data?.length > 0 &&
      methods.data?.length > 0 &&
      accounts.data?.length > 0 &&
      threshold > 0,
    show({ threshold, e: incomeCats.error?.message }),
  );
  const CAT_ROOM = byName(incomeCats.data, "Tiền phòng");
  const CAT_FB = byName(incomeCats.data, "Nhà hàng");
  const CAT_FOOD = byName(expenseCats.data, "Thực phẩm");
  const CAT_REPAIR = byName(expenseCats.data, "Sửa chữa & bảo trì");
  const DEPT_FB = byName(departments.data, "Nhà hàng");
  const DEPT_ENG = byName(departments.data, "Kỹ thuật");
  const CASH = methods.data.find((x) => x.name === "Tiền mặt");
  const BANK = methods.data.find((x) => x.name === "Chuyển khoản");
  const FUND_CASH = CASH.default_account_id;
  const FUND_BANK = BANK.default_account_id;

  const { data: hkCats } = await h.from("income_categories").select("id");
  check(
    "Buồng phòng đọc được danh mục (để dùng chung form)",
    hkCats?.length > 0,
  );

  // ------------------------------------------------------------ Incomes (FR-F03, FR-F06, FR-F07)
  console.log("\n--- Khoản thu ---");
  const payment = (amount, day = 11, method = CASH) => ({
    income_date: D(day),
    category_id: CAT_ROOM,
    amount,
    payment_method_id: method.id,
    account_id: method.default_account_id,
    description: "E2E Tiền phòng 101",
  });

  const p1 = await m
    .from("incomes")
    .insert(payment(1_000_000))
    .select("id, number")
    .single();
  check(
    "Ghi khoản thu 1.000.000: số PT-0101-NNNN",
    !p1.error && /^PT-0101-\d{4}$/.test(p1.data.number),
    p1.error?.message,
  );
  const p2 = await m
    .from("incomes")
    .insert(payment(2_300_000, 12, BANK))
    .select("id")
    .single();
  check("Ghi khoản thu 2.300.000 (chuyển khoản)", !p2.error, p2.error?.message);
  const rRead = await r.from("incomes").select("id").eq("id", p1.data.id);
  check("Lễ tân đọc được khoản thu", rRead.data?.length === 1);
  const rUpdate = await r
    .from("incomes")
    .update({ description: "Hacked" })
    .eq("id", p1.data.id)
    .select("id");
  check(
    "Lễ tân không sửa được khoản thu (RLS)",
    (rUpdate.data ?? []).length === 0,
  );
  const hRead = await h.from("incomes").select("id").eq("id", p1.data.id);
  check(
    "Buồng phòng không đọc được khoản thu",
    (hRead.data ?? []).length === 0,
  );

  const rPay = await r.from("incomes").insert(payment(1)).select("id");
  check(
    "Lễ tân không ghi được khoản thu",
    !!rPay.error || (rPay.data ?? []).length === 0,
  );

  // Cancel ("Xóa") the first income.
  const v1 = await m
    .from("incomes")
    .update({ void_reason: "Thu nhầm" })
    .eq("id", p1.data.id)
    .is("voided_at", null)
    .select("id, voided_at, voided_by");
  check(
    "Hủy khoản thu 1.000.000: ghi người hủy và thời điểm hủy",
    v1.data?.[0]?.voided_at && v1.data[0].voided_by === manager.id,
    show({ v1: v1.data, e: v1.error?.message }),
  );
  const editVoided = await m
    .from("incomes")
    .update({ amount: 5 })
    .eq("id", p1.data.id)
    .select("id");
  check(
    "Không sửa được khoản thu đã hủy",
    !!editVoided.error || (editVoided.data ?? []).length === 0,
  );
  const unvoid = await m
    .from("incomes")
    .update({ void_reason: null })
    .eq("id", p1.data.id)
    .select("id");
  check(
    "Không bỏ hủy được khoản thu",
    !!unvoid.error || (unvoid.data ?? []).length === 0,
  );
  deletedIds.push(p1.data.id);
  const rDel = await r
    .from("incomes")
    .delete()
    .eq("id", p1.data.id)
    .select("id");
  check(
    "Lễ tân không xóa được khoản thu",
    (rDel.data ?? []).length === 0 &&
      !!(await one(admin, "incomes", p1.data.id, "id")),
  );
  const del = await m
    .from("incomes")
    .delete()
    .eq("id", p1.data.id)
    .select("id");
  const { data: gone } = await admin
    .from("incomes")
    .select("id")
    .eq("id", p1.data.id);
  check(
    "Quản lý xóa hẳn được khoản thu (FR-F12)",
    del.data?.length === 1 && gone?.length === 0,
    del.error?.message,
  );

  // ------------------------------------------------------------ Manual income (FR-F03, FR-F06)
  console.log("\n--- Sửa và tách khoản thu ---");
  const fb = await m
    .from("incomes")
    .insert({
      income_date: D(13),
      category_id: CAT_FB,
      amount: 750_000,
      payment_method_id: CASH.id,
      account_id: FUND_CASH,
      description: "E2E Doanh thu nhà hàng ca tối",
    })
    .select("id, number")
    .single();
  check("Ghi khoản thu nhà hàng 750.000", !fb.error, fb.error?.message);
  const fbEdit = await m
    .from("incomes")
    .update({ amount: 800_000, description: "E2E Doanh thu nhà hàng (sửa)" })
    .eq("id", fb.data.id)
    .select("amount, number");
  check(
    "Sửa khoản thu: 800.000, số phiếu không đổi",
    fbEdit.data?.[0]?.amount === 800_000 &&
      fbEdit.data[0].number === fb.data.number,
    fbEdit.error?.message,
  );
  const badIncome = await m.from("incomes").insert(payment(0)).select("id");
  check("Không ghi được khoản thu số tiền 0", !!badIncome.error);
  const noDesc = await m
    .from("incomes")
    .insert({ ...payment(100), description: "  " })
    .select("id");
  check("Không ghi được khoản thu thiếu diễn giải", !!noDesc.error);

  // One receipt with room and food: one INSERT, all or nothing (FR-F09).
  const part = (category_id, amount) => ({
    income_date: D(13),
    category_id,
    amount,
    payment_method_id: BANK.id,
    account_id: FUND_BANK,
    description: "E2E Hóa đơn gộp",
  });
  const splitBad = await m
    .from("incomes")
    .insert([part(CAT_ROOM, 1_625_000), part(CAT_FB, 0)])
    .select("id");
  const { count: splitLeft } = await m
    .from("incomes")
    .select("id", { count: "exact", head: true })
    .eq("description", "E2E Hóa đơn gộp");
  check(
    "Tách hóa đơn: một khoản sai thì không khoản nào được lưu",
    !!splitBad.error && splitLeft === 0,
    String(splitLeft),
  );
  const split = await m
    .from("incomes")
    .insert([part(CAT_ROOM, 1_625_000), part(CAT_FB, 675_000)])
    .select("id, number, amount, category_id");
  check(
    "Tách hóa đơn: 1.625.000 tiền phòng + 675.000 nhà hàng, mỗi khoản một số phiếu",
    split.data?.length === 2 &&
      new Set(split.data.map((row) => row.number)).size === 2 &&
      split.data.find((row) => row.category_id === CAT_ROOM)?.amount ===
        1_625_000 &&
      split.data.find((row) => row.category_id === CAT_FB)?.amount === 675_000,
    split.error?.message ?? show(split.data),
  );
  // Deleted together, so the report totals checked below stay the same.
  deletedIds.push(...(split.data ?? []).map((row) => row.id));
  const splitDel = await m
    .from("incomes")
    .delete()
    .in("id", split.data?.map((row) => row.id) ?? [])
    .select("id");
  check(
    "Xóa hai khoản thu cùng lúc (FR-F12)",
    splitDel.data?.length === 2,
    splitDel.error?.message,
  );

  // ------------------------------------------------------------ Expenses (FR-E02, FR-E04, FR-E05)
  console.log("\n--- Khoản chi và duyệt chi ---");
  const expense = (values) => ({
    expense_date: D(14),
    category_id: CAT_FOOD,
    department_id: DEPT_FB,
    description: "E2E Hải sản",
    amount: 1_200_000,
    status: "paid",
    account_id: FUND_CASH,
    payment_method_id: CASH.id,
    supplier_name: "E2E Chợ Đầm",
    ...values,
  });

  const e1 = await m.from("expenses").insert(expense()).select("*").single();
  check(
    "Chi 1.200.000 đã chi: số PC-0101-NNNN, quản lý được ghi là người duyệt",
    !e1.error &&
      /^PC-0101-\d{4}$/.test(e1.data.number) &&
      e1.data.approved_by === manager.id &&
      !!e1.data.approved_at,
    e1.error?.message,
  );
  const noFund = await m
    .from("expenses")
    .insert(expense({ account_id: null }))
    .select("id");
  check("Khoản đã chi phải có quỹ chi", !!noFund.error);
  const rExpense = await r.from("expenses").insert(expense()).select("id");
  check(
    "Lễ tân không tạo được khoản chi",
    !!rExpense.error || (rExpense.data ?? []).length === 0,
  );

  const big = threshold + 3_000_000;
  const e2 = await m
    .from("expenses")
    .insert(
      expense({
        description: "E2E Sửa máy lạnh",
        category_id: CAT_REPAIR,
        department_id: DEPT_ENG,
        amount: big,
        status: "pending_approval",
        account_id: null,
        payment_method_id: null,
      }),
    )
    .select("id, status, approved_at")
    .single();
  check(
    `Khoản ${big.toLocaleString("vi-VN")} (≥ ngưỡng) chờ duyệt, chưa có người duyệt`,
    e2.data?.status === "pending_approval" && e2.data.approved_at === null,
    e2.error?.message,
  );
  const rApprove = await r
    .from("expenses")
    .update({ status: "approved" })
    .eq("id", e2.data.id)
    .select("id");
  check("Lễ tân không duyệt được", (rApprove.data ?? []).length === 0);
  const approve = await m
    .from("expenses")
    .update({ status: "approved" })
    .eq("id", e2.data.id)
    .eq("status", "pending_approval")
    .select("status, approved_by");
  check(
    "Quản lý duyệt: trạng thái đã duyệt, ghi người duyệt",
    approve.data?.[0]?.status === "approved" &&
      approve.data[0].approved_by === manager.id,
    approve.error?.message,
  );
  const pay = await m
    .from("expenses")
    .update({
      status: "paid",
      account_id: FUND_BANK,
      payment_method_id: BANK.id,
    })
    .eq("id", e2.data.id)
    .select("status");
  check(
    "Chi khoản đã duyệt từ tài khoản ngân hàng",
    pay.data?.[0]?.status === "paid",
    pay.error?.message,
  );

  const e3 = await m
    .from("expenses")
    .insert(
      expense({
        description: "E2E Mua tạm",
        amount: 400_000,
        status: "pending_approval",
        account_id: null,
      }),
    )
    .select("id")
    .single();
  const rejectNoReason = await m
    .from("expenses")
    .update({ status: "rejected" })
    .eq("id", e3.data.id)
    .select("id");
  check("Từ chối phải có lý do", !!rejectNoReason.error);
  const reject = await m
    .from("expenses")
    .update({ status: "rejected", reject_reason: "Không cần mua" })
    .eq("id", e3.data.id)
    .eq("status", "pending_approval")
    .select("status, reject_reason");
  check(
    "Từ chối khoản chi với lý do",
    reject.data?.[0]?.status === "rejected" &&
      reject.data[0].reject_reason === "Không cần mua",
    reject.error?.message,
  );

  const e1Edit = await m
    .from("expenses")
    .update({ amount: 1_300_000 })
    .eq("id", e1.data.id)
    .select("amount, number, approved_by");
  check(
    "Sửa khoản chi lên 1.300.000: số phiếu giữ nguyên, quản lý duyệt lại",
    e1Edit.data?.[0]?.amount === 1_300_000 &&
      e1Edit.data[0].number === e1.data.number &&
      e1Edit.data[0].approved_by === manager.id,
    e1Edit.error?.message,
  );

  const e4 = await m
    .from("expenses")
    .insert(expense({ description: "E2E Chi nhầm", amount: 999_000 }))
    .select("id")
    .single();
  const voidE4 = await m
    .from("expenses")
    .update({ void_reason: "Nhập trùng" })
    .eq("id", e4.data.id)
    .neq("status", "void")
    .select("status, voided_by");
  check(
    "Xóa (hủy) khoản chi: trạng thái đã hủy, ghi người hủy",
    voidE4.data?.[0]?.status === "void" &&
      voidE4.data[0].voided_by === manager.id,
    voidE4.error?.message,
  );
  const editVoidE4 = await m
    .from("expenses")
    .update({ amount: 1 })
    .eq("id", e4.data.id)
    .select("id");
  check(
    "Không sửa được khoản chi đã hủy",
    !!editVoidE4.error || (editVoidE4.data ?? []).length === 0,
  );
  deletedIds.push(e4.data.id);
  const delE4 = await m
    .from("expenses")
    .delete()
    .in("id", [e4.data.id])
    .select("id");
  check(
    "Quản lý xóa hẳn được khoản chi (FR-F12)",
    delE4.data?.length === 1,
    delE4.error?.message,
  );
  const draft = await m
    .from("expenses")
    .insert(
      expense({
        description: "E2E Nháp",
        amount: 50_000,
        status: "draft",
        account_id: null,
      }),
    )
    .select("id, status")
    .single();
  check(
    "Lưu nháp khoản chi không cần quỹ",
    draft.data?.status === "draft",
    draft.error?.message,
  );

  const ITEMS = [
    { name: "Mực", quantity: 1.5, unit: "kg", unit_price: 30_000 },
    { name: "Giảm giá", quantity: 1, unit: "", unit_price: -5_000 },
    // 190.000 for 6 (FR-E07)
    { name: "Chổi", quantity: 6, unit: "cây", unit_price: 31_666.666667 },
  ];
  const listed = await m
    .from("expenses")
    .insert(
      expense({
        description: "E2E Đi chợ",
        amount: 230_000,
        status: "draft",
        items: ITEMS,
      }),
    )
    .select("id, items")
    .single();
  check(
    "Khoản chi giữ giá từng món (FR-E06)",
    JSON.stringify(listed.data?.items?.map((x) => [x.name, x.unit_price])) ===
      JSON.stringify(ITEMS.map((x) => [x.name, x.unit_price])),
    listed.error?.message,
  );
  const wrongSum = await m
    .from("expenses")
    .update({ amount: 232_000 })
    .eq("id", listed.data?.id ?? "")
    .select("id");
  check(
    "Database từ chối số tiền khác tổng các món (FR-E06)",
    wrongSum.error?.code === "23514",
    wrongSum.error?.message ?? "đã được lưu",
  );

  // ------------------------------------------------------------ Reports (FR-D05) and balances (FR-F02)
  console.log("\n--- Báo cáo, biểu đồ và số dư quỹ ---");
  const { data: entries, error: entriesError } = await m
    .from("finance_entries")
    .select("kind, amount, account_id, category, department")
    .gte("entry_date", FROM)
    .lte("entry_date", TO);
  const sum = (rows, kind, filter = () => true) =>
    rows
      .filter((x) => x.kind === kind && filter(x))
      .reduce((s, x) => s + x.amount, 0);
  const income = sum(entries ?? [], "income");
  const spent = sum(entries ?? [], "expense");
  // Incomes: 2.300.000 (room, the cancelled 1.000.000 left out) + 800.000.
  // Expenses: only paid ones: 1.300.000 + big. Rejected, draft, cancelled are out.
  check(
    "Tổng thu tháng = 3.100.000 (không tính khoản thu đã hủy)",
    !entriesError && income === 3_100_000,
    entriesError?.message ?? String(income),
  );
  check(
    `Tổng chi tháng = ${(1_300_000 + big).toLocaleString("vi-VN")} (chỉ khoản đã chi)`,
    spent === 1_300_000 + big,
    String(spent),
  );
  check(
    "Phân loại theo nguồn thu: Tiền phòng 2.300.000, Nhà hàng 800.000",
    sum(entries, "income", (x) => x.category === "Tiền phòng") === 2_300_000 &&
      sum(entries, "income", (x) => x.category === "Nhà hàng") === 800_000,
  );
  check(
    "Phân loại theo bộ phận: Nhà hàng 1.300.000, Kỹ thuật = khoản lớn",
    sum(entries, "expense", (x) => x.department === "Nhà hàng") === 1_300_000 &&
      sum(entries, "expense", (x) => x.department === "Kỹ thuật") === big,
  );

  const after = await balances();
  const delta = (id, field) => after[id][field] - before[id][field];
  check(
    "Số dư quỹ tiền mặt: +800.000 thu, −1.300.000 chi",
    delta(FUND_CASH, "total_in") === 800_000 &&
      delta(FUND_CASH, "total_out") === 1_300_000 &&
      delta(FUND_CASH, "balance") === 800_000 - 1_300_000,
    show({
      in: delta(FUND_CASH, "total_in"),
      out: delta(FUND_CASH, "total_out"),
    }),
  );
  check(
    "Số dư tài khoản ngân hàng: +2.300.000 thu, − khoản lớn",
    delta(FUND_BANK, "total_in") === 2_300_000 &&
      delta(FUND_BANK, "total_out") === big &&
      delta(FUND_BANK, "balance") === 2_300_000 - big,
    show({
      in: delta(FUND_BANK, "total_in"),
      out: delta(FUND_BANK, "total_out"),
    }),
  );

  const rEntries = await r
    .from("finance_entries")
    .select("amount")
    .gte("entry_date", FROM)
    .lte("entry_date", TO);
  check(
    "Lễ tân xem được số liệu báo cáo",
    (rEntries.data ?? []).length === (entries ?? []).length,
  );
  const hEntries = await h
    .from("finance_entries")
    .select("amount")
    .gte("entry_date", FROM)
    .lte("entry_date", TO);
  check(
    "Buồng phòng không xem được số liệu tài chính",
    (hEntries.data ?? []).length === 0,
  );
  const anon = createClient(url, publishableKey, options);
  const anonEntries = await anon
    .from("finance_entries")
    .select("amount")
    .limit(1);
  check(
    "Người chưa đăng nhập không xem được số liệu tài chính",
    (anonEntries.data ?? []).length === 0,
  );

  // ------------------------------------------------------------ Audit log (NFR-07)
  console.log("\n--- Nhật ký ---");
  const { data: audit } = await m
    .from("audit_log")
    .select("table_name, action, actor, old_data")
    .in("row_id", [p1.data.id, e4.data.id]);
  const has = (table, action) =>
    (audit ?? []).some(
      (a) =>
        a.table_name === table && a.action === action && a.actor === manager.id,
    );
  check(
    "Nhật ký giữ khoản thu mới, khoản thu và khoản chi đã xóa, kèm người xóa",
    has("incomes", "insert") &&
      has("incomes", "delete") &&
      has("expenses", "delete") &&
      audit.find((a) => a.table_name === "incomes" && a.action === "delete")
        ?.old_data?.amount === 1_000_000,
    show(audit),
  );
  const rAudit = await r
    .from("audit_log")
    .select("id")
    .in("row_id", [p1.data.id]);
  check("Lễ tân không xem được nhật ký", (rAudit.data ?? []).length === 0);
} catch (error) {
  failures += 1;
  console.log(`FAIL  Lỗi khi chạy: ${error.message}`);
} finally {
  await cleanup();
}

console.log(
  `\n${checks - failures}/${checks} kiểm tra đạt${failures ? `, ${failures} lỗi` : ""}.`,
);
process.exit(failures ? 1 : 0);
