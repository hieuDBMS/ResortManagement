import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCurrentUser, managerClient } from "@/lib/auth";
import { fakeClient, fakeQuery } from "@/test/fake-supabase";

let server: unknown;
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));

type Answer = { data?: unknown; error?: unknown };

function signIn(profile: Answer, claims: object | null = { sub: "u1" }) {
  const client = fakeClient({ queries: [fakeQuery(profile)] });
  server = {
    ...client,
    auth: { getClaims: async () => ({ data: claims ? { claims } : null }) },
  };
}

const active = {
  full_name: "Lan",
  role: "manager",
  is_active: true,
  requested_role: null,
};

beforeEach(() => {
  server = undefined;
});

describe("getCurrentUser (FR-A07, FR-A08)", () => {
  it("returns an active staff member", async () => {
    signIn({ data: active });
    expect(await getCurrentUser()).toEqual({
      id: "u1",
      name: "Lan",
      role: "manager",
      isManager: true,
    });
    signIn({ data: { ...active, role: "receptionist" } });
    expect((await getCurrentUser()).isManager).toBe(false);
  });

  it("sends a signed-out visitor to the sign-in page", async () => {
    signIn({ data: null }, null);
    await expect(getCurrentUser()).rejects.toThrow("redirect /login");
  });

  it.each([
    ["locked", { ...active, is_active: false }],
    ["guest", { ...active, role: "guest" }],
    ["pending", { ...active, role: "guest", requested_role: "receptionist" }],
    ["missing", null],
  ])("signs out a %s account", async (_, data) => {
    signIn({ data });
    await expect(getCurrentUser()).rejects.toThrow("redirect /auth/denied");
  });

  it("does not sign out when the profile cannot be read", async () => {
    signIn({ data: null, error: { message: "timeout" } });
    await expect(getCurrentUser()).rejects.toThrow(/timeout/);
  });
});

it("gives a client for writing to managers only", async () => {
  server = fakeClient({ isManager: true });
  expect(await managerClient()).toBe(server);
  server = fakeClient({ isManager: false });
  expect(await managerClient()).toBeNull();
});
