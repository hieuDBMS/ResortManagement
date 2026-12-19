"use client";

import { useEffect, useRef, useState } from "react";

import {
  SCAN_GROUP,
  SCAN_MAX_BYTES,
  type ScanKind,
  type ScanResult,
} from "@/lib/finance/scan";
import { sendScan } from "@/lib/finance/scan-client";
import { joinDays, withTyped } from "@/lib/finance/scan-pages";
import type { Draft } from "@/lib/finance/drafts";

/** Most files in one batch; they are read a few at a time. */
export const MAX_BATCH = 20;

/** Longest side sent to the model; enough for small print on a receipt. */
const MAX_SIDE = 2000;

/**
 * Shrinks a photo to MAX_SIDE and re-encodes it as JPEG, so a 12 MP phone
 * picture uploads in well under a megabyte. PDFs and files the browser
 * cannot decode are sent as they are.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 1_500_000 && file.type !== "image/heic") {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  return blob
    ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", {
        type: "image/jpeg",
      })
    : file;
}

export type ScanItem = {
  id: number;
  file: File;
  /** Which receipt of a photo that shows several (FR-F14). */
  part?: { index: number; count: number };
  status: "waiting" | "reading" | "ready" | "failed" | "saved" | "skipped";
  result?: ScanResult;
  /** For the purchase book: as read, before its pages were put together. */
  read?: ScanResult;
  /** The pages this day was put together from (FR-F22). */
  pages?: ScanItem[];
  /** Taken apart by the manager: never joined again. */
  alone?: boolean;
  error?: string;
  /** Not read because of a limit or lost connection; retried together. */
  blocked?: boolean;
  /** Object URL of the photo; PDFs have none. */
  preview?: string;
};

type Queue = {
  items: ScanItem[];
  /** The receipt whose values are in the form. */
  shown?: ScanItem;
};

const EMPTY: Queue = { items: [] };

const isOpen = (item: ScanItem) =>
  item.status !== "saved" && item.status !== "skipped";
const isRead = (item: ScanItem) =>
  item.status === "ready" || item.status === "failed";

/** A day of the purchase book, which can go on in another photo (FR-F22). */
const isBook = (item: ScanItem) =>
  item.status === "ready" && Boolean(item.result?.book);
/** May still turn out to be a page of a day that was read. */
const isUnread = (item: ScanItem) =>
  item.status === "waiting" ||
  item.status === "reading" ||
  (item.status === "failed" && !item.part);

const filesOf = (items: ScanItem[]) =>
  new Set(
    items.flatMap((item) => item.pages ?? [item]).map(({ file }) => file),
  );

/** The queue with the pages of each day put together in one item (FR-F22). */
function joinPages(items: ScanItem[], shown: ScanItem | undefined): ScanItem[] {
  const pages = items.flatMap((item) => {
    const result = item.read ?? item.result;
    return result && !item.alone
      ? [
          {
            id: item.id,
            file: item.file,
            result,
            locked: !isOpen(item) || item.id === shown?.id,
          },
        ]
      : [];
  });
  const days = joinDays(pages);
  return items.flatMap((item) => {
    const day = days.find(({ ids }) => ids.includes(item.id));
    if (!day) return [item];
    // The day takes the place of its first page in the list.
    const members = items.filter(({ id }) => day.ids.includes(id));
    if (members[0] !== item) return [];
    if (members.length === 1) {
      return [{ ...item, read: item.read ?? item.result, result: day.result }];
    }
    const first = members.find(({ id }) => id === day.ids[0]) ?? item;
    return [
      {
        ...first,
        part: undefined,
        read: day.joined,
        result: day.result,
        pages: members.flatMap((member) => member.pages ?? [member]),
      },
    ];
  });
}

function revoke(items: ScanItem[]) {
  for (const { preview } of items.flatMap((item) => item.pages ?? [item]))
    if (preview) URL.revokeObjectURL(preview);
}

/**
 * Receipts picked for one form (FR-F08, FR-F10). One photo fills the form.
 * Several photos make a batch, read a few per request to save quota (FR-F13),
 * one request after another (a save waits for at most one). A photo that
 * shows several receipts becomes one item per receipt (FR-F14), and the form
 * visits all of them in turn. Pages of the purchase book are put together per
 * day first, so they wait until every photo has been read (FR-F22).
 * `typed` gives what is in the form now, or null when it may already be saved.
 */
export function useScanQueue(kind: ScanKind, typed: () => Draft | null) {
  const [queue, setQueue] = useState<Queue>(EMPTY);
  const [limited, setLimited] = useState(false);
  // The current queue for the reading loop, which outlives a render.
  const latest = useRef<Queue>(EMPTY);
  const lastId = useRef(0);
  // Changed when the queue is replaced, so that an old loop stops.
  const session = useRef(0);
  const running = useRef(false);

  function commit(next: Queue) {
    latest.current = next;
    setQueue(next);
  }

  function update(id: number, change: Partial<ScanItem>) {
    const { items, shown } = latest.current;
    const changed = items.map((item) =>
      item.id === id ? { ...item, ...change } : item,
    );
    commit({
      items: changed,
      shown: changed.find((item) => item.id === shown?.id) ?? shown,
    });
  }

  /** Puts what was read from a file in its place, one item per receipt. */
  function settle(id: number, found: Change[]) {
    if (found.length === 1) return update(id, found[0]);
    const { items, shown } = latest.current;
    const next = items.flatMap((item) =>
      item.id === id
        ? found.map((change, index): ScanItem => ({
            ...item,
            ...change,
            id: ++lastId.current,
            part: { index, count: found.length },
          }))
        : [item],
    );
    commit({
      items: next,
      // Only a receipt of this batch may keep the form: values left from an
      // earlier photo would otherwise hold up the new ones.
      shown: next.find((item) => item.id === shown?.id),
    });
  }

  /** Shows the next receipt that was read, if the form is free. */
  function showNext() {
    const { shown } = latest.current;
    const complete = !latest.current.items.some(isUnread);
    const items = complete
      ? joinPages(latest.current.items, shown)
      : latest.current.items;
    const ready = (item: ScanItem) =>
      (items.length > 1 ? isRead(item) : hasValues(item)) &&
      // A photo not read yet can hold the rest of this day.
      (complete || !isBook(item));
    const next = shown && items.length > 1 ? undefined : items.find(ready);
    commit({ items, shown: next ?? shown });
  }

  async function run() {
    if (running.current) return;
    running.current = true;
    const mine = session.current;
    for (;;) {
      const waiting = latest.current.items.filter(
        (item) => item.status === "waiting",
      );
      if (waiting.length === 0) break;
      for (const item of waiting.slice(0, SCAN_GROUP)) {
        update(item.id, { status: "reading" });
      }
      const group = await nextGroup(waiting);
      if (session.current !== mine) return;
      // Those that did not fit wait for the next request.
      for (const item of waiting.slice(group.length, SCAN_GROUP)) {
        update(item.id, { status: "waiting" });
      }
      const { changes, stop } = await read(kind, group);
      if (session.current !== mine) return;
      group.forEach(({ item }, i) => settle(item.id, changes[i]));
      if (stop) {
        // The rest would fail the same way and only use up quota.
        for (const item of latest.current.items) {
          if (item.status === "waiting") update(item.id, stop);
        }
      }
      showNext();
    }
    running.current = false;
  }

  function clear(shown?: ScanItem) {
    session.current += 1;
    running.current = false;
    revoke(latest.current.items);
    commit({ items: [], shown });
  }

  /** Adds photos to the batch; a single new photo replaces the last one. */
  function pick(files: File[]) {
    if (files.length === 0) return;
    putAside();
    const { items, shown } = latest.current;
    const append =
      items.length > 1 ||
      (files.length > 1 && items.some(hasValues)) ||
      // The next photo can be the next page of the same day (FR-F22).
      items.some((item) => isOpen(item) && isBook(item));
    if (!append) clear(files.length > 1 ? undefined : shown);
    const kept = latest.current.items;
    // The same file twice is the same receipt: it must not be recorded twice.
    const seen = new Set([...filesOf(kept.filter(isOpen))].map(fingerprint));
    const fresh = files.filter((file) => {
      const key = fingerprint(file);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const added = fresh
      .slice(0, Math.max(0, MAX_BATCH - filesOf(kept).size))
      .map((file): ScanItem => ({
        id: ++lastId.current,
        file,
        status: "waiting",
        preview: file.type.startsWith("image/")
          ? URL.createObjectURL(file)
          : undefined,
      }));
    setLimited(added.length < fresh.length);
    commit({ items: [...kept, ...added], shown: latest.current.shown });
    showNext();
    void run();
  }

  /**
   * Takes a day of the purchase book out of the form, with the corrections
   * made there, so that the pages picked now can be added to it. One that may
   * already be saved stays: adding to it could record its items twice.
   */
  function putAside() {
    const { items, shown } = latest.current;
    const item = items.find(({ id }) => id === shown?.id);
    if (!item?.result || !isBook(item) || item.alone) return;
    const draft = typed();
    if (!draft) return;
    const read = { ...(item.read ?? item.result), date: item.result.date };
    update(item.id, { read: withTyped(read, draft) });
    commit({ items: latest.current.items, shown: undefined });
  }

  /** Undoes putting pages together: each one is a record of its own again. */
  function split(id: number) {
    const { items } = latest.current;
    const next = items.flatMap((item) =>
      item.id === id && item.pages
        ? item.pages.map((page): ScanItem => {
            const read = page.read ?? page.result;
            return {
              ...page,
              id: ++lastId.current,
              alone: true,
              result: read && {
                ...read,
                // The date of the day is still the best guess for each page.
                date: read.book?.date ?? item.result?.date ?? read.date,
              },
            };
          })
        : [item],
    );
    commit({ items: next, shown: undefined });
    showNext();
  }

  /** Reads a failed photo again, with those stopped by the same limit. */
  function retry(id: number) {
    for (const item of latest.current.items) {
      if (item.id === id || (item.status === "failed" && item.blocked)) {
        update(item.id, {
          status: "waiting",
          error: undefined,
          blocked: undefined,
        });
      }
    }
    const { items, shown } = latest.current;
    commit({ items, shown: shown?.id === id ? undefined : shown });
    showNext();
    void run();
  }

  /**
   * Marks a receipt and moves on to the next one. `done` means there is
   * nothing left and the form can close; `saved` counts a batch's receipts.
   */
  function finish(id: number | undefined, status: "saved" | "skipped") {
    if (id !== undefined) update(id, { status });
    const { items, shown } = latest.current;
    if (shown?.id === id) commit({ items, shown: undefined });
    const batch = items.length > 1;
    const done = !batch || !items.some(isOpen);
    if (!done) showNext();
    return {
      done,
      saved: batch ? items.filter((i) => i.status === "saved").length : 0,
    };
  }

  function reset() {
    clear();
    setLimited(false);
  }

  useEffect(
    () => () => {
      session.current += 1;
      running.current = false;
      revoke(latest.current.items);
    },
    [],
  );

  const { items, shown } = queue;
  const batch = items.length > 1;
  return {
    kind,
    items,
    shown,
    batch,
    limited,
    /** Receipts of a batch that are neither saved nor skipped. */
    left: batch ? items.filter(isOpen).length : 0,
    /** A batch is being read and no receipt is ready for the form yet. */
    waiting: batch && !shown,
    pick,
    retry,
    finish,
    split,
    reset,
  };
}

export type ScanQueue = ReturnType<typeof useScanQueue>;

function hasValues(item: ScanItem) {
  return item.status === "ready";
}

const fingerprint = (file: File) =>
  `${file.name}|${file.size}|${file.lastModified}`;

/**
 * Results of files read since the page was loaded, so that picking the same
 * photo again after closing the form does not use another request.
 */
const alreadyRead = new Map<string, ScanResult[]>();
const MAX_REMEMBERED = 100;

type Upload = { item: ScanItem; file: File };

/**
 * The next files to read with one request: up to SCAN_GROUP photos that fit
 * the upload limit together. A PDF can have many pages and goes alone.
 */
async function nextGroup(waiting: ScanItem[]): Promise<Upload[]> {
  const group: Upload[] = [];
  let bytes = 0;
  for (const item of waiting.slice(0, SCAN_GROUP)) {
    const alone = !item.file.type.startsWith("image/");
    if (alone && group.length > 0) break;
    const file = await shrinkImage(item.file).catch(() => item.file);
    bytes += file.size;
    if (group.length > 0 && bytes > SCAN_MAX_BYTES) break;
    group.push({ item, file });
    if (alone) break;
  }
  return group;
}

type Change = Partial<ScanItem>;

/**
 * For each file of the group, in order, one change per receipt in it. `stop` is the change for
 * every file not sent yet when another request would fail as well.
 */
async function read(
  kind: ScanKind,
  group: Upload[],
): Promise<{ changes: Change[][]; stop?: Change }> {
  const changes: Change[][] = group.map(() => []);
  const send: number[] = [];
  const keys = group.map(({ item }) => `${kind}|${fingerprint(item.file)}`);
  group.forEach(({ file }, i) => {
    const results = alreadyRead.get(keys[i]);
    if (results) {
      changes[i] = results.map((result) => ({ status: "ready", result }));
    } else if (file.size > SCAN_MAX_BYTES) {
      changes[i] = [
        {
          status: "failed",
          error: "Tệp quá lớn (tối đa 4 MB). Chụp lại hoặc nén tệp.",
        },
      ];
    } else {
      send.push(i);
    }
  });
  if (send.length === 0) return { changes };

  const formData = new FormData();
  formData.set("kind", kind);
  for (const i of send) formData.append("file", group[i].file);
  let stop: Change | undefined;
  const state = await sendScan(formData);
  if (!state.results && state.stop) {
    stop = { status: "failed", error: state.message, blocked: true };
  }
  send.forEach((i, n) => {
    if (!state.results) {
      changes[i] = [stop ?? { status: "failed", error: state.message }];
      return;
    }
    const receipts = state.results[n];
    changes[i] = receipts.map((one): Change =>
      one.ok
        ? { status: "ready", result: one.data }
        : { status: "failed", error: one.message },
    );
    const read = receipts.flatMap((one) => (one.ok ? [one.data] : []));
    // Kept only when complete, so that the rest can still be read again.
    if (read.length === receipts.length) alreadyRead.set(keys[i], read);
  });
  for (const key of alreadyRead.keys()) {
    if (alreadyRead.size <= MAX_REMEMBERED) break;
    alreadyRead.delete(key);
  }
  return { changes, stop };
}
