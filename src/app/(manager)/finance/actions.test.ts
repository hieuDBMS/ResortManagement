import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  approveExpense,
  rejectExpense,
  saveExpense,
  saveIncome,
  saveInvoice,
  voidIncome,
  voidInvoice,
} from "@/app/(manager)/finance/actions";
import { financeErrorMessage, NO_PERMISSION } from "@/lib/finance/errors";
import {
  argOf,
  fakeClient,
  fakeQuery,
  type FakeClient,
} from "@/test/fake-supabase";

let server: FakeClient;

vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
}));

const ID = "6c1f8a52-0d9e-4c7b-9a51-3a8f7e2b1c40";
const ID2 = "0b2e7d14-5f3a-4e61-8c09-1d4a6b7c8e92";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const income = {
  income_date: "2026-12-17",
  category_id: ID,
  amount: "1.000.000",
  payment_method_id: ID,
  account_id: ID2,
  description: "Thu HD-2612-0001 · Lan",
};

beforeEach(() => {
  server = fakeClient({ isManager: true });
  revalidatePath.mockClear();
});

describe("only managers write finance records", () => {
  it("refuses every action for a non-manager without touching the database", async () => {
    server = fakeClient({ isManager: false });
    for (const action of [
      saveInvoice,
      saveIncome,
      saveExpense,
      voidInvoice,
      voidIncome,
    ]) {
      expect(await action(form({}))).toEqual({ message: NO_PERMISSION });
    }
    expect(server.from).not.toHaveBeenCalled();
  });
});

describe("saveInvoice (FR-BL03)", () => {
  it("sends the header and lines to save_invoice in one call", async () => {
    server = fakeClient({
      isManager: true,
      rpc: { save_invoice: { data: ID } },
    });

    const state = await saveInvoice(
      form({
        issued_on: "2026-12-17",
        guest_name: "Lan",
        lines: JSON.stringify([
          {
            kind: "room",
            description: "P101",
            quantity: 2,
            unit_price: "1500000",
          },
        ]),
      }),
    );

    expect(state).toEqual({ ok: true, id: ID, message: "Đã lập hóa đơn." });
    expect(server.rpc).toHaveBeenCalledWith("save_invoice", {
      p_invoice: {
        id: null,
        issued_on: "2026-12-17",
        guest_name: "Lan",
        booking_code: "",
        note: "",
      },
      p_lines: [
        {
          kind: "room",
          description: "P101",
          quantity: 2,
          unit_price: 1_500_000,
        },
      ],
    });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("explains a total lowered below what is already paid", async () => {
    const error = {
      code: "23514",
      message:
        'new row for relation "invoices" violates check constraint "invoices_paid_le_total"',
    };
    server = fakeClient({ isManager: true, rpc: { save_invoice: { error } } });

    const state = await saveInvoice(
      form({
        id: ID,
        issued_on: "2026-12-17",
        guest_name: "Lan",
        lines: JSON.stringify([
          { kind: "room", description: "P", quantity: 1, unit_price: "10" },
        ]),
      }),
    );

    expect(state.ok).toBeUndefined();
    expect(state.message).toBe(financeErrorMessage(error));
    expect(state.message).toContain("Số đã thu sẽ lớn hơn tổng hóa đơn");
  });

  it("returns field errors without calling the database", async () => {
    const state = await saveInvoice(
      form({ issued_on: "", guest_name: "", lines: "[]" }),
    );
    expect(state.errors?.guest_name).toBe("Nhập tên khách.");
    expect(server.rpc).toHaveBeenCalledTimes(1); // only is_manager
  });
});

describe("saveIncome (FR-F03, FR-BL04)", () => {
  it("inserts a payment linked to its invoice", async () => {
    const insert = fakeQuery({ data: [{ id: ID }] });
    server = fakeClient({ isManager: true, queries: [insert] });

    const state = await saveIncome(form({ ...income, invoice_id: ID2 }));

    expect(state).toEqual({
      ok: true,
      id: ID,
      message: "Đã ghi nhận thanh toán.",
    });
    expect(server.from).toHaveBeenCalledWith("incomes");
    expect(argOf(insert, "insert")).toMatchObject({
      amount: 1_000_000,
      invoice_id: ID2,
    });
  });

  it("updates only a record that is not cancelled", async () => {
    const update = fakeQuery({ data: [{ id: ID }] });
    server = fakeClient({ isManager: true, queries: [update] });

    await saveIncome(form({ ...income, id: ID }));

    expect(argOf(update, "update")).not.toHaveProperty("id");
    expect(update.calls).toContainEqual(["eq", "id", ID]);
    expect(update.calls).toContainEqual(["is", "voided_at", null]);
  });

  it("shows the database's own message for a business rule", async () => {
    const insert = fakeQuery({
      data: null,
      error: { code: "P0001", message: "Không thu tiền cho hóa đơn đã hủy." },
    });
    server = fakeClient({ isManager: true, queries: [insert] });

    const state = await saveIncome(form({ ...income, invoice_id: ID2 }));

    expect(state).toEqual({ message: "Không thu tiền cho hóa đơn đã hủy." });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("cancelling ('xóa') keeps the record (NFR-07)", () => {
  it("sets a reason instead of deleting", async () => {
    const update = fakeQuery({ data: [{ id: ID }] });
    server = fakeClient({ isManager: true, queries: [update] });

    const state = await voidIncome(form({ id: ID, reason: "Nhập nhầm" }));

    expect(state.ok).toBe(true);
    expect(argOf(update, "update")).toEqual({ void_reason: "Nhập nhầm" });
  });

  it("reports a record already cancelled or hidden by RLS", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: [] })],
    });
    const state = await voidInvoice(form({ id: ID, reason: "Khách hủy" }));
    expect(state.ok).toBeUndefined();
    expect(state.message).toContain("Không tìm thấy chứng từ");
  });

  it("needs a reason", async () => {
    const state = await voidInvoice(form({ id: ID, reason: "" }));
    expect(state.errors?.reason).toBeDefined();
    expect(server.from).not.toHaveBeenCalled();
  });
});

describe("expenses (FR-E02, FR-E04, FR-E05)", () => {
  it("creates an expense with an empty supplier stored as null", async () => {
    const insert = fakeQuery({ data: [{ id: ID }] });
    server = fakeClient({ isManager: true, queries: [insert] });

    const state = await saveExpense(
      form({
        expense_date: "2026-12-17",
        category_id: ID,
        department_id: ID2,
        description: "Rau củ",
        amount: "3.920.000",
        status: "paid",
        account_id: ID2,
      }),
    );

    expect(state.message).toBe("Đã tạo khoản chi.");
    expect(argOf(insert, "insert")).toMatchObject({
      status: "paid",
      amount: 3_920_000,
      supplier_name: null,
      account_id: ID2,
    });
  });

  it("approves only an expense that is still pending", async () => {
    const update = fakeQuery({ data: [{ id: ID }] });
    server = fakeClient({ isManager: true, queries: [update] });

    await approveExpense(form({ id: ID }));

    expect(argOf(update, "update")).toEqual({ status: "approved" });
    expect(update.calls).toContainEqual(["eq", "status", "pending_approval"]);
  });

  it("rejects with the reason", async () => {
    const update = fakeQuery({ data: [{ id: ID }] });
    server = fakeClient({ isManager: true, queries: [update] });

    const state = await rejectExpense(
      form({ id: ID, reason: "Chưa có báo giá" }),
    );

    expect(state.message).toBe("Đã từ chối khoản chi.");
    expect(argOf(update, "update")).toEqual({
      status: "rejected",
      reject_reason: "Chưa có báo giá",
    });
  });
});
