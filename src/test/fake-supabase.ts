import { vi } from "vitest";

type Result = { data?: unknown; error?: unknown; count?: number };

/**
 * A chainable stand-in for a Supabase query. Every builder method is
 * recorded in `calls`; awaiting the query (or calling maybeSingle) gives
 * `result`.
 */
export function fakeQuery(result: Result = { data: null, error: null }) {
  const calls: Array<[string, ...unknown[]]> = [];
  const query = {
    calls,
    maybeSingle: vi.fn(() => Promise.resolve({ error: null, ...result })),
    single: vi.fn(() => Promise.resolve({ error: null, ...result })),
    then(
      resolve: (value: Result) => unknown,
      reject?: (reason: unknown) => unknown,
    ) {
      return Promise.resolve({ error: null, ...result }).then(resolve, reject);
    },
  } as Record<string, unknown> & {
    calls: typeof calls;
    maybeSingle: ReturnType<typeof vi.fn>;
  };
  for (const method of [
    "select",
    "insert",
    "upsert",
    "update",
    "delete",
    "eq",
    "neq",
    "is",
    "in",
    "not",
    "or",
    "gte",
    "lte",
    "order",
    "limit",
    "range",
  ]) {
    query[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return query;
    };
  }
  return query;
}

export type FakeQuery = ReturnType<typeof fakeQuery>;

/** The argument a query passed to one of its builder methods. */
export function argOf(query: FakeQuery, method: string): unknown {
  return query.calls.find(([name]) => name === method)?.[1];
}

/**
 * A fake Supabase client. `queries` are handed out in order, one per
 * `from()` call; `rpc` answers is_manager and
 * can_approve_purchases with `isManager`, and any function named in `rpc`.
 */
export function fakeClient({
  queries = [],
  isManager = false,
  rpc = {},
}: {
  queries?: FakeQuery[];
  isManager?: boolean;
  rpc?: Record<string, Result>;
} = {}) {
  const pending = [...queries];
  return {
    from: vi.fn(() => pending.shift() ?? fakeQuery()),
    rpc: vi.fn((name: string) =>
      fakeQuery({
        data: ["is_manager", "can_approve_purchases"].includes(name)
          ? isManager
          : null,
        error: null,
        ...rpc[name],
      }),
    ),
    auth: {
      signInWithPassword: vi.fn(),
      signOut: vi.fn(() => Promise.resolve({ error: null })),
      admin: {
        createUser: vi.fn(),
        deleteUser: vi.fn(() => Promise.resolve({ data: {}, error: null })),
      },
    },
  };
}

export type FakeClient = ReturnType<typeof fakeClient>;
