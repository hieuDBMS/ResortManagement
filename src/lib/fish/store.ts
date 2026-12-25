"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { boxViews, type Book } from "@/lib/fish/boxes";
import {
  copyKey,
  forget,
  keep,
  keptJson,
  keysFrom,
  rowPrefix,
} from "@/lib/fish/keep";
import { patchedBox, undoOf } from "@/lib/fish/rearrange";
import { sendLot, type SendLot } from "@/lib/fish/send";
import {
  emptyLot,
  type Basket,
  type Box,
  type BoxPatch,
  type Changes,
  type Lot,
  type LotPatch,
  type SyncAnswer,
} from "@/lib/fish/types";
import { todayInResort } from "@/lib/finance/period";

/**
 * One lot on this phone (ADR 0025): the server's copy with what was changed here on top.
 * A change is kept in the phone first, shown at once, and sent by itself until the server
 * confirms it, however long that takes. Every row carries its own id and version, so
 * sending it again cannot count it twice; that is why this may resend by itself and a form
 * with money may not (ADR 0009, 0010).
 */

export type SyncStatus =
  /** Everything here is on the server. */
  | "saved"
  | "sending"
  /** Kept on this phone until there is a network. */
  | "waiting"
  /** The server said no; a person has to decide. */
  | "refused"
  | "signed-out";

export type LotState = Book & {
  baskets: Basket[];
  /** Something is known: from this phone or from the server. */
  loaded: boolean;
  /** Neither the server nor this phone has such a lot. */
  missing: boolean;
  canWrite: boolean;
  /** Baskets and other changes that the server has not confirmed. */
  unsent: number;
  status: SyncStatus;
  problem: string | null;
  /** False when the phone cannot keep rows: closing the page would lose them. */
  safe: boolean;
};

type Copy = {
  lot: Lot | null;
  boxes: Record<string, Box>;
  baskets: Record<string, Basket>;
  /** Server time of the last answer; null before the first one. */
  since: string | null;
  canWrite: boolean;
};

const POLL_MS = 10_000;
const CLOSED_POLL_MS = 60_000;
/** Fields are sent once the typing pauses; baskets at once. */
const TYPING_MS = 700;
const RETRY_MS = 2000;
const RETRY_MAX_MS = 30_000;

const byId = <T extends { id: string }>(rows: T[]): Record<string, T> =>
  Object.fromEntries(rows.map((row) => [row.id, row]));

const NOTHING: Copy = {
  lot: null,
  boxes: {},
  baskets: {},
  since: null,
  canWrite: true,
};

const copyOf = (answer: SyncAnswer): Copy => ({
  lot: answer.lot,
  boxes: byId(answer.boxes),
  baskets: byId(answer.baskets),
  since: answer.now,
  canWrite: answer.can_write,
});

type Unsent = {
  lot: LotPatch | null;
  boxes: Map<string, BoxPatch>;
  baskets: Map<string, Basket>;
};

const nothingUnsent = (): Unsent => ({
  lot: null,
  boxes: new Map(),
  baskets: new Map(),
});

function stateOf(
  id: string,
  copy: Copy,
  unsent: Unsent,
  more: Pick<LotState, "status" | "problem" | "safe">,
): LotState {
  const boxes = { ...copy.boxes };
  for (const [boxId, patch] of unsent.boxes) {
    boxes[boxId] = patchedBox(boxId, boxes[boxId], patch);
  }
  const baskets = { ...copy.baskets };
  for (const basket of unsent.baskets.values()) {
    const known = baskets[basket.id];
    if (!known || known.changed_ms <= basket.changed_ms) {
      baskets[basket.id] = basket;
    }
  }
  const known = copy.lot !== null || unsent.lot !== null;
  const lists = {
    boxes: Object.values(boxes),
    baskets: Object.values(baskets),
  };
  return {
    lot: { ...(copy.lot ?? emptyLot(id, todayInResort())), ...unsent.lot },
    ...lists,
    views: boxViews(lists.boxes, lists.baskets),
    loaded: known,
    missing: !known && copy.since !== null,
    canWrite: copy.canWrite,
    unsent: unsent.baskets.size + unsent.boxes.size + (unsent.lot ? 1 : 0),
    ...more,
  };
}

export type LotStore = ReturnType<typeof createLotStore>;

export function createLotStore(id: string, send: SendLot = sendLot) {
  let copy = keptJson<Copy>(copyKey(id)) ?? NOTHING;
  const unsent = nothingUnsent();
  let safe = true;
  let busy = false;
  let answered = true;
  let refusal: string | null = null;
  let signedOut = false;
  let watchers = 0;
  let retry = RETRY_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  const prefix = rowPrefix(id);
  const readRow = (key: string, json: unknown) => {
    const [kind, rowId] = key.slice(prefix.length).split(":");
    if (!json || typeof json !== "object") return;
    if (kind === "lot") unsent.lot = json as LotPatch;
    else if (kind === "box") unsent.boxes.set(rowId, json as BoxPatch);
    else if (kind === "basket") {
      const basket = json as Basket;
      const mine = unsent.baskets.get(rowId);
      if (!mine || mine.changed_ms < basket.changed_ms) {
        unsent.baskets.set(rowId, basket);
      }
    }
  };
  for (const key of keysFrom(prefix)) readRow(key, keptJson(key));

  const isUnsent = () =>
    unsent.lot !== null || unsent.boxes.size > 0 || unsent.baskets.size > 0;

  const compute = () =>
    stateOf(id, copy, unsent, {
      safe,
      problem: refusal,
      status: !isUnsent()
        ? signedOut
          ? "signed-out"
          : "saved"
        : refusal !== null
          ? "refused"
          : signedOut
            ? "signed-out"
            : answered
              ? "sending"
              : "waiting",
    });
  let state = compute();
  const refresh = () => {
    state = compute();
    listeners.forEach((listener) => listener());
  };

  const put = (name: string, value: unknown) => {
    safe = keep(prefix + name, JSON.stringify(value)) && safe;
  };

  /** Shows a change at once, keeps it and sends it. Gives the changes that undo it. */
  function apply(changes: Changes): Changes {
    const undo = undoOf(changes, state, Date.now());
    if (changes.lot) {
      unsent.lot = { ...unsent.lot, ...changes.lot };
      put("lot", unsent.lot);
    }
    for (const [boxId, patch] of Object.entries(changes.boxes ?? {})) {
      const merged = { ...unsent.boxes.get(boxId), ...patch };
      unsent.boxes.set(boxId, merged);
      put(`box:${boxId}`, merged);
    }
    for (const basket of changes.baskets ?? []) {
      unsent.baskets.set(basket.id, basket);
      put(`basket:${basket.id}`, basket);
    }
    refusal = null;
    refresh();
    if (changes.baskets || !answered) void sync();
    else plan(TYPING_MS);
    return undo;
  }

  function take(answer: SyncAnswer) {
    const before = copy;
    if (answer.full) copy = copyOf(answer);
    else {
      copy = {
        lot: answer.lot,
        boxes: { ...copy.boxes, ...byId(answer.boxes) },
        baskets: { ...copy.baskets },
        since: answer.now,
        canWrite: answer.can_write,
      };
      for (const basket of answer.baskets) {
        const known = copy.baskets[basket.id];
        if (!known || known.changed_ms <= basket.changed_ms) {
          copy.baskets[basket.id] = basket;
        }
      }
    }
    // A basket whose box is not here: something was missed, so read all of it again.
    if (
      !answer.full &&
      Object.values(copy.baskets).some((b) => !copy.boxes[b.box_id])
    ) {
      copy.since = null;
    }
    const { since: _then, ...old } = before;
    const { since: _now, ...fresh } = copy;
    void _then;
    void _now;
    if (JSON.stringify(old) !== JSON.stringify(fresh)) {
      // Only a copy: when there is no room for it, the rows that wait matter more.
      if (!keep(copyKey(id), JSON.stringify(copy))) forget(copyKey(id));
    }
  }

  function plan(ms: number) {
    clearTimeout(timer);
    timer = setTimeout(() => void sync(), ms);
  }

  async function sync(): Promise<void> {
    if (busy) return;
    const sending = isUnsent() && refusal === null;
    if (!sending && (watchers === 0 || document.hidden)) return;
    if (!navigator.onLine) {
      // "online" calls again; a phone that is wrong about that asks once in a while.
      answered = false;
      refresh();
      plan(RETRY_MAX_MS);
      return;
    }
    clearTimeout(timer);
    busy = true;
    const sent = sending
      ? {
          lot: unsent.lot,
          boxes: new Map(unsent.boxes),
          baskets: new Map(unsent.baskets),
        }
      : nothingUnsent();
    if (sending) refresh();
    const result = await send(id, copy.since, sent);
    busy = false;

    if ("answer" in result) {
      answered = true;
      signedOut = false;
      retry = RETRY_MS;
      take(result.answer);
      settle(sent);
      if (!isUnsent()) refusal = null;
      refresh();
      if (isUnsent() && refusal === null) return sync();
      plan(state.lot.closed_at ? CLOSED_POLL_MS : POLL_MS);
      return;
    }
    answered = false;
    signedOut = result.failure === "signed-out";
    if (result.failure === "refused" && sending) {
      refusal = result.message;
      // What the server has now, without these rows, so that the person can decide.
      refresh();
      plan(RETRY_MS);
      return;
    }
    if (result.failure === "refused") refusal = result.message;
    refresh();
    plan(retry);
    retry = Math.min(retry * 2, RETRY_MAX_MS);
  }

  /** Confirmed rows are forgotten, unless they were changed again in the meantime. */
  function settle(sent: Unsent) {
    if (sent.lot && unsent.lot) {
      const left = Object.fromEntries(
        Object.entries(unsent.lot).filter(
          ([key, value]) => sent.lot![key as keyof LotPatch] !== value,
        ),
      );
      if (Object.keys(left).length > 0) {
        unsent.lot = left;
        put("lot", left);
      } else {
        unsent.lot = null;
        forget(`${prefix}lot`);
      }
    }
    for (const [boxId, patch] of sent.boxes) {
      if (unsent.boxes.get(boxId) !== patch) continue;
      unsent.boxes.delete(boxId);
      forget(`${prefix}box:${boxId}`);
    }
    for (const [basketId, basket] of sent.baskets) {
      if (unsent.baskets.get(basketId) !== basket) continue;
      unsent.baskets.delete(basketId);
      forget(`${prefix}basket:${basketId}`);
    }
  }

  if (typeof window !== "undefined") {
    window.addEventListener("online", () => void sync());
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) void sync();
    });
    // Another tab of the same phone weighs into the same lot.
    window.addEventListener("storage", ({ key, newValue }) => {
      if (!key?.startsWith(prefix) || !newValue) return;
      readRow(key, keptJson(key));
      refresh();
    });
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Keeps the lot up to date while a screen shows it. */
    watch() {
      watchers += 1;
      void sync();
      return () => {
        watchers -= 1;
      };
    },
    apply,
    sync,
    /** What the server rendered; used when it is newer than the copy on this phone. */
    seed(answer: SyncAnswer) {
      if (copy.since && copy.since >= answer.now) return;
      take({ ...answer, full: true });
      refresh();
    },
    /** Tries again after a refusal. */
    retry() {
      refusal = null;
      refresh();
      void sync();
    },
    /** Gives up what the server refused. */
    discard() {
      unsent.lot = null;
      unsent.boxes.clear();
      unsent.baskets.clear();
      for (const key of keysFrom(prefix)) forget(key);
      refusal = null;
      refresh();
      void sync();
    },
  };
}

const stores = new Map<string, LotStore>();

/** The one store of a lot in this tab. Only in the browser: a server serves many people. */
export function openLot(id: string): LotStore {
  let store = stores.get(id);
  if (!store) {
    store = createLotStore(id);
    stores.set(id, store);
  }
  return store;
}

const LOADING = { status: "saved", problem: null, safe: true } as const;
const noChanges = () => () => {};

/**
 * A lot, kept up to date while the component is shown. `initial` is what the server read;
 * give the component the id of the lot as its key.
 */
export function useLot(id: string, initial?: SyncAnswer) {
  const [first] = useState(() =>
    stateOf(id, initial ? copyOf(initial) : NOTHING, nothingUnsent(), LOADING),
  );
  const [store] = useState(() => {
    if (typeof window === "undefined") return null;
    const opened = openLot(id);
    if (initial) opened.seed(initial);
    return opened;
  });
  const state = useSyncExternalStore(
    store?.subscribe ?? noChanges,
    store?.getState ?? (() => first),
    () => first,
  );
  useEffect(() => store?.watch(), [store]);
  return { state, store };
}
