import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ASK_MS,
  CHECK_MS,
  mergeOrders,
  useLiveOrders,
} from "@/components/menu/use-live-orders";
import type { MenuOrder } from "@/lib/menu/types";

/** The orders in the database, what was asked of it, and the channels that were opened. */
let table: MenuOrder[];
let asked: string[][];
let channels: FakeChannel[];
const left = vi.fn();

class FakeChannel {
  hear: Record<string, (message: never) => void> = {};
  status: (status: string) => void = () => {};
  constructor(
    readonly name: string,
    readonly options: unknown,
  ) {}
  on(type: string, _filter: unknown, hear: (message: never) => void) {
    this.hear[type] = hear;
    return this;
  }
  subscribe(status: (status: string) => void) {
    this.status = status;
    return this;
  }
  say(type: string, message: unknown) {
    this.hear[type](message as never);
  }
}

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "t" } } }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
    },
    realtime: { setAuth: async () => {} },
    channel: (name: string, options: unknown) => {
      channels.push(new FakeChannel(name, options));
      return channels.at(-1);
    },
    removeChannel: async (channel: FakeChannel) => {
      left(channel.name);
      channel.status("CLOSED");
    },
    from: () => {
      const filters: string[] = [];
      asked.push(filters);
      const query = {
        select: () => query,
        gte: (column: string, value: string) => {
          filters.push(`${column} >= ${value}`);
          return query;
        },
        order: () => query,
        limit: async () => ({ data: [...table], error: null }),
      };
      return query;
    },
  }),
}));

const NOW = "2026-12-31T02:23:48Z";
const order = (id: string, at: string, more = {}) =>
  ({
    id,
    status: "new",
    created_at: at,
    updated_at: at,
    ...more,
  }) as unknown as MenuOrder;

const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const said = (type: string, message: unknown) =>
  act(async () => {
    channels.at(-1)!.say(type, message);
    await vi.advanceTimersByTimeAsync(0);
  });
const ready = (status = "ok") =>
  said("system", { extension: "postgres_changes", status });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(NOW) });
  table = [];
  asked = [];
  channels = [];
  left.mockReset();
});
afterEach(() => vi.useRealTimers());

const open = async () => {
  const { result, unmount } = renderHook(() => useLiveOrders());
  await wait(0);
  return { result, unmount };
};
const ids = (orders: MenuOrder[] | null) => orders?.map(({ id }) => id);

describe("useLiveOrders (FR-Q09)", () => {
  it("shows an order sent while the channel says it is there but does not follow yet", async () => {
    const { result } = await open();
    act(() => channels[0].status("SUBSCRIBED"));
    expect(result.current.live).toBeNull();
    // Three seconds after the screen was opened, as on the morning it was missed.
    table.push(order("a", "2026-12-31T02:23:51Z"));
    await ready();
    expect(result.current.live).toBe(true);
    expect(ids(result.current.orders)).toEqual(["a"]);
  });

  it("asks every few seconds until the channel is live, and seldom after", async () => {
    const { result } = await open();
    table.push(order("a", "2026-12-31T02:23:49Z"));
    await wait(ASK_MS);
    expect(ids(result.current.orders)).toEqual(["a"]);
    await ready();
    const before = asked.length;
    await wait(CHECK_MS - 1);
    expect(asked).toHaveLength(before);
    await wait(1);
    expect(asked).toHaveLength(before + 1);
    // Only what may be new, in the same words, so that the browser asks no leave again.
    expect(asked.at(-1)).toEqual([
      "created_at >= 2026-12-30T02:00:00.000Z",
      "updated_at >= 2026-12-31T02:22:49.000Z",
    ]);
  });

  it("shows at once what the channel tells", async () => {
    const { result } = await open();
    await ready();
    await said("postgres_changes", {
      new: order("a", "2026-12-31T02:24:00Z"),
    });
    await said("postgres_changes", {
      new: order("a", "2026-12-31T02:24:00Z", {
        status: "printed",
        updated_at: "2026-12-31T02:25:00Z",
      }),
    });
    expect(result.current.orders).toMatchObject([
      { id: "a", status: "printed" },
    ]);
  });

  it.each([
    ["closed", () => channels.at(-1)!.status("CLOSED")],
    ["broken", () => channels.at(-1)!.status("CHANNEL_ERROR")],
    [
      "refused",
      () => channels.at(-1)!.say("postgres_changes", { errors: ["401"] }),
    ],
    [
      "not followed",
      () =>
        channels
          .at(-1)!
          .say("system", { extension: "postgres_changes", status: "error" }),
    ],
  ])("opens another channel when one is %s", async (_, breakIt) => {
    const { result } = await open();
    await ready();
    await act(async () => {
      breakIt();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.live).toBe(false);
    expect(left).toHaveBeenCalledTimes(1);
    await wait(1_000);
    expect(channels).toHaveLength(2);
    expect(channels[1].name).not.toBe(channels[0].name);
    await ready();
    expect(result.current.live).toBe(true);
    // What the old one still says is nobody's business.
    act(() => channels[0].status("CLOSED"));
    expect(result.current.live).toBe(true);
  });

  it("asks nothing more once the screen is left", async () => {
    const { unmount } = await open();
    await ready();
    unmount();
    const before = asked.length;
    await wait(10 * CHECK_MS);
    expect(asked).toHaveLength(before);
    expect(channels).toHaveLength(1);
    expect(left).toHaveBeenCalledTimes(1);
  });
});

describe("mergeOrders", () => {
  const now = Date.parse(NOW);
  const a = order("a", "2026-12-31T02:00:00Z");

  it("keeps the list as it is when nothing is new", () => {
    const list = [a];
    expect(mergeOrders(list, [{ ...a }], now)).toBe(list);
    expect(mergeOrders(null, [], now)).toEqual([]);
  });

  it("never goes back to an older state, and forgets orders after a day", () => {
    const done = { ...a, status: "done", updated_at: "2026-12-31T02:10:00Z" };
    const b = order("b", "2026-12-31T02:20:00Z");
    const list = mergeOrders([done as MenuOrder], [a, b], now);
    expect(list.map(({ id, status }) => `${id} ${status}`)).toEqual([
      "b new",
      "a done",
    ]);
    expect(mergeOrders(list, [], now + 24 * 3_600_000)).toEqual([]);
  });
});
