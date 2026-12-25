import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  copyKey,
  forgetCopies,
  keep,
  rowPrefix,
  unsentLots,
} from "@/lib/fish/keep";
import type { SendLot } from "@/lib/fish/send";
import { createLotStore } from "@/lib/fish/store";
import {
  emptyLot,
  type Basket,
  type Box,
  type Lot,
  type SyncAnswer,
} from "@/lib/fish/types";
import { patchedBox } from "@/lib/fish/rearrange";
import { baskets, box, EVENING } from "@/test/fish-fixtures";

const LOT = "00000000-0000-4000-8000-000000000001";

/** A server that follows the rules of sync_fish_lot(), with its answers under our control. */
function server() {
  const rows = {
    lot: null as Lot | null,
    boxes: new Map<string, Box>(),
    baskets: new Map<string, Basket>(),
  };
  let time = 0;
  let next: "answer" | "lose" | "offline" | "refuse" | "signed-out" = "answer";
  const calls: { baskets: string[]; lot: object | null }[] = [];
  const send = vi.fn<SendLot>(async (id, _since, sent) => {
    const how = next;
    next = "answer";
    calls.push({ baskets: [...sent.baskets.keys()], lot: sent.lot });
    if (how === "offline") return { failure: "unanswered" };
    if (how === "signed-out") return { failure: "signed-out" };
    if (how === "refuse") return { failure: "refused", message: "Đã chốt." };
    if (sent.lot) {
      rows.lot = { ...(rows.lot ?? emptyLot(id, "2026-11-03")), ...sent.lot };
    }
    for (const [boxId, patch] of sent.boxes) {
      rows.boxes.set(boxId, patchedBox(boxId, rows.boxes.get(boxId), patch));
    }
    for (const basket of sent.baskets.values()) {
      const known = rows.baskets.get(basket.id);
      if (!known || known.changed_ms < basket.changed_ms) {
        rows.baskets.set(basket.id, basket);
      }
    }
    // Saved, but the phone never hears of it.
    if (how === "lose") return { failure: "unanswered" };
    return { answer: read() };
  });
  const read = (): SyncAnswer => ({
    now: `2026-11-03T11:00:${String(++time).padStart(2, "0")}+00:00`,
    full: true,
    can_write: true,
    lot: rows.lot,
    boxes: [...rows.boxes.values()],
    baskets: [...rows.baskets.values()],
  });
  return {
    rows,
    calls,
    send,
    read,
    answer: (how: typeof next) => (next = how),
  };
}

const first = (id: string, kg: number, at = EVENING): Basket =>
  ({ ...baskets("a", [kg], at)[0], id }) satisfies Basket;

let online = true;
beforeEach(() => {
  localStorage.clear();
  online = true;
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
  vi.useFakeTimers({ now: EVENING });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

describe("a lot on this phone (ADR 0025)", () => {
  function begin() {
    const remote = server();
    const store = createLotStore(LOT, remote.send);
    store.apply({
      lot: { buyer_name: "Anh Ba" },
      boxes: { a: { position: 1 } },
      baskets: [first("k1", 15)],
    });
    return { remote, store };
  }

  it("shows a basket at once and keeps it before it is sent", async () => {
    online = false;
    const { store, remote } = begin();
    expect(store.getState()).toMatchObject({ unsent: 3, loaded: true });
    expect(store.getState().views[0].kg).toBe(15);
    expect(localStorage.getItem(`${rowPrefix(LOT)}basket:k1`)).toContain("15");
    await settle();
    expect(store.getState().status).toBe("waiting");
    expect(remote.calls).toHaveLength(0);
  });

  it("is sent by itself, and forgotten once the server has it", async () => {
    const { store, remote } = begin();
    await settle();
    expect(store.getState()).toMatchObject({ status: "saved", unsent: 0 });
    expect(remote.rows.baskets.get("k1")?.kg).toBe(15);
    expect(unsentLots()).toEqual([]);
  });

  it("goes on after the page was closed without a network", async () => {
    online = false;
    const { remote } = begin();
    await settle();
    online = true;
    const later = createLotStore(LOT, remote.send);
    expect(later.getState().views[0].kg).toBe(15);
    await later.sync();
    expect(remote.rows.baskets.size).toBe(1);
    expect(later.getState().status).toBe("saved");
  });

  it("counts a basket once when the answer was lost", async () => {
    const remote = server();
    const store = createLotStore(LOT, remote.send);
    remote.answer("lose");
    store.apply({
      lot: {},
      boxes: { a: { position: 1 } },
      baskets: [first("k1", 15)],
    });
    await settle();
    expect(store.getState()).toMatchObject({ status: "waiting", unsent: 3 });
    await settle(2500);
    expect(store.getState()).toMatchObject({ status: "saved", unsent: 0 });
    expect(remote.calls.map((call) => call.baskets)).toEqual([["k1"], ["k1"]]);
    expect(store.getState().views[0].kg).toBe(15);
  });

  it("does not lose a correction made while the first weight was on its way", async () => {
    const { store, remote } = begin();
    const [basket] = store.getState().baskets;
    store.apply({
      baskets: [{ ...basket, kg: 16, changed_ms: basket.changed_ms + 1 }],
    });
    await settle();
    expect(remote.rows.baskets.get("k1")?.kg).toBe(16);
    expect(store.getState()).toMatchObject({ unsent: 0 });
    expect(store.getState().views[0].kg).toBe(16);
  });

  it("never puts an older version over a newer one from the server", async () => {
    const { store, remote } = begin();
    await settle();
    const saved = remote.rows.baskets.get("k1")!;
    remote.rows.baskets.set("k1", {
      ...saved,
      kg: 20,
      changed_ms: saved.changed_ms + 100,
    });
    store.apply({
      baskets: [{ ...saved, kg: 18, changed_ms: saved.changed_ms + 50 }],
    });
    await settle();
    expect(store.getState().views[0].kg).toBe(20);
  });

  it("stops at a refusal and asks, without losing anything", async () => {
    const { store, remote } = begin();
    await settle();
    remote.answer("refuse");
    store.apply({ baskets: [first("k2", 9, EVENING + 5000)] });
    await settle();
    expect(store.getState()).toMatchObject({
      status: "refused",
      problem: "Đã chốt.",
      unsent: 1,
    });
    await settle(60_000);
    // It is not sent again on its own.
    expect(remote.rows.baskets.has("k2")).toBe(false);
    store.retry();
    await settle();
    expect(remote.rows.baskets.get("k2")?.kg).toBe(9);
    expect(store.getState().status).toBe("saved");
  });

  it("gives up only when it is told to", async () => {
    const { store, remote } = begin();
    await settle();
    remote.answer("refuse");
    store.apply({ baskets: [first("k2", 9, EVENING + 5000)] });
    await settle();
    store.discard();
    await settle();
    expect(store.getState()).toMatchObject({ unsent: 0, problem: null });
    expect(store.getState().views[0].kg).toBe(15);
    expect(unsentLots()).toEqual([]);
  });

  it("keeps everything while somebody has to sign in again", async () => {
    const remote = server();
    remote.answer("signed-out");
    const store = createLotStore(LOT, remote.send);
    store.apply({ lot: { pond: "Ao 2" } });
    await settle(1000);
    expect(store.getState()).toMatchObject({ status: "signed-out", unsent: 1 });
    // The sign-in page clears copies, never what waits.
    forgetCopies();
    expect(unsentLots()).toEqual([LOT]);
  });

  it("sends a field that is being typed in one go", async () => {
    const { store, remote } = begin();
    await settle();
    remote.calls.length = 0;
    for (const name of ["C", "Ch", "Chị", "Chị Tư"]) {
      store.apply({ lot: { buyer_name: name } });
      await settle(150);
    }
    expect(remote.calls).toHaveLength(0);
    await settle(1000);
    expect(remote.calls.map((call) => call.lot)).toEqual([
      { buyer_name: "Chị Tư" },
    ]);
  });

  it("gives the changes that undo a change", async () => {
    const { store } = begin();
    const undo = store.apply({ baskets: [first("k2", 9, EVENING + 5000)] });
    expect(store.getState().views[0].kg).toBe(24);
    store.apply(undo);
    expect(store.getState().views[0].kg).toBe(15);
  });

  it("asks for all of it again when a box is missing", async () => {
    const remote = server();
    const store = createLotStore(LOT, async () => ({
      answer: {
        ...remote.read(),
        full: false,
        lot: emptyLot(LOT, "2026-11-03"),
        baskets: [first("k1", 5)],
      },
    }));
    await store.sync();
    store.apply({ lot: { pond: "x" } });
    await settle(1000);
    const kept = JSON.parse(localStorage.getItem(copyKey(LOT))!) as {
      since: string | null;
    };
    expect(kept.since).toBeNull();
  });
});

describe("what a phone keeps", () => {
  it("makes room for unsent baskets when it is full", () => {
    localStorage.setItem(copyKey("old"), "{}");
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (this.getItem(copyKey("old")) !== null) {
        throw new DOMException("full", "QuotaExceededError");
      }
      real.call(this, key, value);
    });
    expect(keep(`${rowPrefix(LOT)}basket:k1`, "1")).toBe(true);
    expect(localStorage.getItem(copyKey("old"))).toBeNull();
  });

  it("says so when nothing can be kept, and still goes on", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    online = false;
    const store = createLotStore(LOT, server().send);
    store.apply({
      lot: {},
      boxes: { a: box("a", 1) },
      baskets: [first("k1", 15)],
    });
    expect(store.getState().safe).toBe(false);
    expect(store.getState().views[0].kg).toBe(15);
  });
});
