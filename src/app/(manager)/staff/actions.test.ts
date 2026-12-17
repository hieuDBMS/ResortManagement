import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  approveSignUp,
  createStaffAccount,
  rejectSignUp,
} from "@/app/(manager)/staff/actions";
import {
  argOf,
  fakeClient,
  fakeQuery,
  type FakeClient,
} from "@/test/fake-supabase";

let server: FakeClient;
let admin: FakeClient;
let hasSecretKey = true;

vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => (hasSecretKey ? admin : null),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

function idForm(id: string) {
  const data = new FormData();
  data.set("id", id);
  return data;
}

const pending = {
  id: "u-9",
  email: "moi@resort.vn",
  role: "guest",
  requested_role: "housekeeping",
};

beforeEach(() => {
  server = fakeClient();
  admin = fakeClient();
  hasSecretKey = true;
});

describe("approveSignUp (FR-A08)", () => {
  it("gives a pending sign-up the role it asked for", async () => {
    const update = fakeQuery({ data: [{ id: "u-9" }] });
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: pending }), update],
    });

    const state = await approveSignUp({}, idForm("u-9"));

    expect(state).toEqual({ ok: true, message: "Đã duyệt moi@resort.vn." });
    expect(argOf(update, "update")).toEqual({
      role: "housekeeping",
      requested_role: null,
    });
    expect(argOf(update, "eq")).toBe("id");
  });

  it("does nothing for someone who is not a manager", async () => {
    server = fakeClient({ isManager: false });

    const state = await approveSignUp({}, idForm("u-9"));

    expect(state.ok).toBeUndefined();
    expect(server.from).not.toHaveBeenCalled();
  });

  it("does not touch an account that is not pending", async () => {
    server = fakeClient({
      isManager: true,
      queries: [
        fakeQuery({
          data: { ...pending, role: "receptionist", requested_role: null },
        }),
      ],
    });

    const state = await approveSignUp({}, idForm("u-9"));

    expect(state.ok).toBeUndefined();
    expect(server.from).toHaveBeenCalledTimes(1); // the read, no update
  });

  it("reports a failure when no row was updated (RLS)", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: pending }), fakeQuery({ data: [] })],
    });

    const state = await approveSignUp({}, idForm("u-9"));

    expect(state.ok).toBeUndefined();
    expect(state.message).toContain("Không duyệt được");
  });
});

describe("rejectSignUp (FR-A08)", () => {
  it("deletes a pending sign-up", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: pending })],
    });

    const state = await rejectSignUp({}, idForm("u-9"));

    expect(state.ok).toBe(true);
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith("u-9");
  });

  it("shows a setup message without the secret key", async () => {
    hasSecretKey = false;
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: pending })],
    });

    const state = await rejectSignUp({}, idForm("u-9"));

    expect(state.ok).toBeUndefined();
    expect(state.message).toContain("SUPABASE_SECRET_KEY");
  });

  it("never deletes an approved staff account", async () => {
    server = fakeClient({
      isManager: true,
      queries: [
        fakeQuery({
          data: { ...pending, role: "manager", requested_role: null },
        }),
      ],
    });

    const state = await rejectSignUp({}, idForm("u-9"));

    expect(state.ok).toBeUndefined();
    expect(admin.auth.admin.deleteUser).not.toHaveBeenCalled();
  });

  it("does nothing for someone who is not a manager", async () => {
    await rejectSignUp({}, idForm("u-9"));

    expect(admin.auth.admin.deleteUser).not.toHaveBeenCalled();
  });
});

describe("createStaffAccount (FR-A06)", () => {
  const values = {
    full_name: "Phạm Thị Lan",
    email: "lan@resort.vn",
    phone: "",
    role: "receptionist",
    password: "matkhau123",
  };
  const staffForm = () => {
    const data = new FormData();
    Object.entries(values).forEach(([key, value]) => data.set(key, value));
    return data;
  };

  it("refuses callers who are not managers", async () => {
    const state = await createStaffAccount({}, staffForm());

    expect(state.message).toContain("Chỉ quản lý");
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  });

  it("creates a confirmed account with the role set at once", async () => {
    server = fakeClient({ isManager: true });
    const update = fakeQuery();
    admin = fakeClient({ queries: [update] });
    admin.auth.admin.createUser.mockResolvedValue({
      data: { user: { id: "u-5" } },
      error: null,
    });

    const state = await createStaffAccount({}, staffForm());

    expect(state.ok).toBe(true);
    expect(admin.auth.admin.createUser).toHaveBeenCalledWith(
      expect.objectContaining({ email_confirm: true }),
    );
    expect(argOf(update, "update")).toEqual({
      role: "receptionist",
      full_name: "Phạm Thị Lan",
      phone: null,
    });
  });
});
