import { beforeEach, expect, it, vi } from "vitest";

const admin = { name: "admin" };
const own = { name: "own" };
const getCurrentUser = vi.fn();
const loadCatalogs = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/auth", () => ({ getCurrentUser }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => own }));
vi.mock("@/lib/finance/queries", () => ({ loadCatalogs }));

const { getCatalogs } = await import("@/lib/finance/data");

beforeEach(() => {
  vi.unstubAllEnvs();
  getCurrentUser.mockReset().mockResolvedValue({ isManager: false });
  loadCatalogs.mockReset().mockResolvedValue({ data: {}, error: null });
});

it("does not read shared catalogues for someone who is not active staff", async () => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
  getCurrentUser.mockRejectedValue(new Error("redirect /auth/denied"));
  await expect(getCatalogs()).rejects.toThrow("redirect /auth/denied");
  expect(loadCatalogs).not.toHaveBeenCalled();
});

it("reads the shared copy with the secret key, else with the user's session", async () => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
  await getCatalogs();
  expect(loadCatalogs).toHaveBeenLastCalledWith(admin);
  vi.stubEnv("SUPABASE_SECRET_KEY", "");
  await getCatalogs();
  expect(loadCatalogs).toHaveBeenLastCalledWith(own);
});
