import { beforeEach, describe, expect, it, vi } from "vitest";

import { signIn, signUp } from "@/app/login/actions";
import {
  argOf,
  fakeClient,
  fakeQuery,
  type FakeClient,
} from "@/test/fake-supabase";

let server: FakeClient;
let admin: FakeClient;
let hasSecretKey = true;

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => (hasSecretKey ? admin : null),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

function form(values: Record<string, string>) {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
}

const signUpForm = {
  full_name: "Lê Văn Bình",
  email: "Binh.Le@Resort.vn",
  phone: "0905 000 111",
  role: "manager",
  password: "matkhau123",
  password_confirm: "matkhau123",
};

describe("signUp (FR-A08)", () => {
  beforeEach(() => {
    server = fakeClient();
    admin = fakeClient();
    hasSecretKey = true;
  });

  it("shows a setup message instead of crashing without the secret key", async () => {
    hasSecretKey = false;

    const state = await signUp({}, form(signUpForm));

    expect(state.ok).toBeUndefined();
    expect(state.message).toContain("SUPABASE_SECRET_KEY");
    expect(state.values?.email).toBe("binh.le@resort.vn");
  });

  it("explains a missing profiles table", async () => {
    admin = fakeClient({
      queries: [
        fakeQuery({ error: { code: "PGRST205", message: "no table" } }),
      ],
    });
    admin.auth.admin.createUser.mockResolvedValue({
      data: { user: { id: "u-3" } },
      error: null,
    });

    const state = await signUp({}, form(signUpForm));

    expect(state.message).toContain("migration");
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith("u-3");
  });

  it("creates a confirmed account that only requests the role", async () => {
    const profileUpdate = fakeQuery();
    admin = fakeClient({ queries: [profileUpdate] });
    admin.auth.admin.createUser.mockResolvedValue({
      data: { user: { id: "u-1" } },
      error: null,
    });

    const state = await signUp({}, form(signUpForm));

    expect(state.ok).toBe(true);
    expect(state.message).toContain("chờ quản lý duyệt");
    expect(admin.auth.admin.createUser).toHaveBeenCalledWith({
      email: "binh.le@resort.vn",
      password: "matkhau123",
      email_confirm: true,
      user_metadata: { full_name: "Lê Văn Bình" },
    });
    // The role itself stays "guest": a sign-up never grants access.
    expect(argOf(profileUpdate, "update")).toEqual({
      full_name: "Lê Văn Bình",
      phone: "0905 000 111",
      requested_role: "manager",
    });
    expect(argOf(profileUpdate, "eq")).toBe("id");
    expect(server.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("returns field errors and creates nothing when the form is invalid", async () => {
    const state = await signUp(
      {},
      form({ ...signUpForm, role: "guest", password_confirm: "khac" }),
    );

    expect(state.errors).toMatchObject({
      role: expect.any(String),
      password_confirm: expect.any(String),
    });
    expect(state.values?.email).toBe("Binh.Le@Resort.vn");
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  });

  it("reports an email that is already registered", async () => {
    admin.auth.admin.createUser.mockResolvedValue({
      data: { user: null },
      error: { code: "email_exists", message: "exists" },
    });

    const state = await signUp({}, form(signUpForm));

    expect(state.errors?.email).toBe("Email này đã được đăng ký.");
    expect(state.ok).toBeUndefined();
  });

  it("deletes the new user when the profile cannot be saved", async () => {
    admin = fakeClient({
      queries: [fakeQuery({ error: { message: "boom" } })],
    });
    admin.auth.admin.createUser.mockResolvedValue({
      data: { user: { id: "u-2" } },
      error: null,
    });

    const state = await signUp({}, form(signUpForm));

    expect(state.ok).toBeUndefined();
    expect(state.message).toBeDefined();
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith("u-2");
  });
});

describe("signIn (FR-A07, FR-A08)", () => {
  const credentials = { email: "nv@resort.vn", password: "matkhau123" };

  function signedInWith(profile: Record<string, unknown> | null) {
    server = fakeClient({ queries: [fakeQuery({ data: profile })] });
    server.auth.signInWithPassword.mockResolvedValue({
      data: { user: { id: "u-1" } },
      error: null,
    });
  }

  it.each([
    ["/purchasing/abc", "REDIRECT /purchasing/abc"],
    ["https://evil.example/purchasing", "REDIRECT /dashboard"],
    ["//evil.example", "REDIRECT /dashboard"],
  ])("opens the screen that a link was about: %s", async (next, target) => {
    signedInWith({
      role: "manager",
      is_active: true,
      requested_role: null,
    });
    await expect(signIn({}, form({ ...credentials, next }))).rejects.toThrow(
      new Error(target),
    );
  });

  it("sends active staff to the dashboard", async () => {
    signedInWith({
      role: "receptionist",
      is_active: true,
      requested_role: null,
    });

    await expect(signIn({}, form(credentials))).rejects.toThrow(
      "REDIRECT /dashboard",
    );
    expect(server.auth.signOut).not.toHaveBeenCalled();
  });

  it("signs a director in with a name instead of an email (FR-A10)", async () => {
    signedInWith({ role: "director", is_active: true, requested_role: null });
    await expect(
      signIn({}, form({ ...credentials, email: "DungHoa" })),
    ).rejects.toThrow("REDIRECT /dashboard");
    expect(server.auth.signInWithPassword).toHaveBeenCalledWith({
      email: "dunghoa@resort.internal",
      password: credentials.password,
    });
  });

  it("refuses a sign-up that is still waiting for approval", async () => {
    signedInWith({ role: "guest", is_active: true, requested_role: "manager" });

    const state = await signIn({}, form(credentials));

    expect(state.error).toContain("chờ quản lý duyệt");
    expect(server.auth.signOut).toHaveBeenCalled();
  });

  it("refuses a locked account", async () => {
    signedInWith({ role: "manager", is_active: false, requested_role: null });

    const state = await signIn({}, form(credentials));

    expect(state.error).toBe("Tài khoản này đã bị khóa.");
    expect(server.auth.signOut).toHaveBeenCalled();
  });

  it("explains that the migrations have not been applied", async () => {
    server = fakeClient({
      queries: [
        fakeQuery({ error: { code: "PGRST205", message: "no table" } }),
      ],
    });
    server.auth.signInWithPassword.mockResolvedValue({
      data: { user: { id: "u-1" } },
      error: null,
    });

    const state = await signIn({}, form(credentials));

    expect(state.error).toContain("migration");
    expect(server.auth.signOut).toHaveBeenCalled();
  });

  it("refuses an account without a profile", async () => {
    signedInWith(null);

    const state = await signIn({}, form(credentials));

    expect(state.error).toContain("hồ sơ");
    expect(server.auth.signOut).toHaveBeenCalled();
  });

  it("explains an unconfirmed email instead of a wrong password", async () => {
    server = fakeClient();
    server.auth.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { code: "email_not_confirmed", message: "Email not confirmed" },
    });

    const state = await signIn({}, form(credentials));

    expect(state.error).toContain("chưa được xác nhận email");
  });

  it("reports wrong credentials", async () => {
    server = fakeClient();
    server.auth.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { code: "invalid_credentials", message: "Invalid" },
    });

    const state = await signIn({}, form(credentials));

    expect(state.error).toBe("Tên đăng nhập hoặc mật khẩu không đúng.");
    expect(state.email).toBe("nv@resort.vn");
  });
});
