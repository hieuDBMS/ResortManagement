"use client";

import { useSyncExternalStore } from "react";

import { shrinkImage } from "@/lib/photo";
import {
  dropFile,
  putFile,
  waitingFiles,
  type WaitingFile,
} from "@/lib/receipts/outbox-files";
import {
  receiptPath,
  type KeepAnswer,
  type Receipt,
  type ReceiptOwner,
} from "@/lib/receipts/types";
import { newRequestId } from "@/lib/request-id";

/**
 * Sends pictures of bills to the server, one after another, while the person goes on
 * working (FR-F26, ADR 0026). A picture is kept on this phone until the server has it, and
 * is sent again by itself: unlike money, sending it twice changes nothing.
 */

export type WaitingPicture = {
  key: string;
  id: string;
  records: string[];
  name: string;
  type: string;
  /** Address of the picture on this phone; a PDF has one too. */
  preview: string;
  /** Why the server will never take it. */
  refused?: string;
};

export type Outbox = {
  waiting: WaitingPicture[];
  sending: boolean;
  /** Why the last attempt did not work; it is tried again by itself. */
  message?: string;
  /** Sent since the page was opened, by record: a list read before that lacks them. */
  sent: Record<string, Receipt[]>;
  /** Taken away since then. */
  removed: ReadonlySet<string>;
};

const EMPTY: Outbox = {
  waiting: [],
  sending: false,
  sent: {},
  removed: new Set(),
};

let state = EMPTY;
const listeners = new Set<() => void>();

function set(patch: Partial<Outbox>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useOutbox = (): Outbox =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY,
  );

/** One id for a file however often it is used: a photo of two receipts is one picture. */
const ids = new WeakMap<File, string>();
function idOf(file: File): string {
  const id = ids.get(file) ?? newRequestId();
  ids.set(file, id);
  return id;
}

const describe = (file: WaitingFile): WaitingPicture => ({
  key: file.key,
  id: file.id,
  records: file.records,
  name: file.name,
  type: file.type,
  preview: URL.createObjectURL(new Blob([file.bytes], { type: file.type })),
});

/** Keeps the pictures of saved records on this phone and starts sending them. */
export async function keepPictures(
  files: File[],
  owner: ReceiptOwner,
  records: string[],
): Promise<void> {
  if (records.length === 0) return;
  for (const original of files) {
    const id = idOf(original);
    const key = `${id}:${records.join(",")}`;
    if (state.waiting.some((picture) => picture.key === key)) continue;
    const file = await shrinkImage(original).catch(() => original);
    const kept: WaitingFile = {
      key,
      id,
      owner,
      records,
      name: file.name,
      type: file.type,
      bytes: await file.arrayBuffer(),
      at: Date.now(),
    };
    await putFile(kept);
    set({ waiting: [...state.waiting, describe(kept)] });
  }
  void sendPictures();
}

/** Longest wait for one picture; the server gives up at 60 seconds. */
const SEND_WAIT_MS = 58_000;
const NO_NETWORK = "Đang mất mạng. Ảnh nằm trong máy, có mạng sẽ tự gửi.";
const NO_ANSWER = "Máy chủ chưa nhận được ảnh. Sẽ tự gửi lại.";
const SIGNED_OUT = "Phiên đăng nhập đã hết. Đăng nhập lại để gửi ảnh.";

async function send(file: WaitingFile): Promise<KeepAnswer> {
  const later = (message: string): KeepAnswer => ({
    problem: "later",
    message,
  });
  const formData = new FormData();
  formData.set("id", file.id);
  formData.set("owner", file.owner);
  formData.set("records", file.records.join(","));
  formData.set("file", new Blob([file.bytes], { type: file.type }), file.name);
  try {
    const response = await fetch("/finance/receipts", {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(SEND_WAIT_MS),
    });
    // The proxy sends a signed-out user to the sign-in page.
    if (response.redirected) return later(SIGNED_OUT);
    if (response.status === 413) {
      return { problem: "refused", message: "Tệp quá lớn (tối đa 4 MB)." };
    }
    if (!response.ok) return later(NO_ANSWER);
    return (await response.json()) as KeepAnswer;
  } catch {
    return later(navigator.onLine ? NO_ANSWER : NO_NETWORK);
  }
}

/** Waits between attempts; the last one again and again. */
const TRY_AGAIN_MS = [10_000, 60_000, 300_000];
let failures = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Sent, or given up. One that the phone could not delete must not be sent for ever. */
const settled = new Set<string>();

/** The queue as this phone has it, also after the app was closed. */
async function readWaiting(): Promise<WaitingFile[]> {
  const files = (await waitingFiles()).filter(({ key }) => !settled.has(key));
  const known = new Map(state.waiting.map((picture) => [picture.key, picture]));
  const waiting = files.map((file) => known.get(file.key) ?? describe(file));
  // Sent by another tab.
  for (const { key, preview } of state.waiting) {
    if (!files.some((file) => file.key === key)) URL.revokeObjectURL(preview);
  }
  if (waiting.length > 0 || state.waiting.length > 0) set({ waiting });
  return files;
}

function finish(picture: WaitingPicture) {
  const { id, name, type, preview } = picture;
  const sent = { ...state.sent };
  for (const record of picture.records) {
    sent[record] = [
      ...(sent[record] ?? []).filter((kept) => kept.id !== id),
      { id, name, mime_type: type },
    ];
  }
  set({
    sent,
    waiting: state.waiting.filter(({ key }) => key !== picture.key),
  });
  URL.revokeObjectURL(preview);
}

let running = false;

/** Sends everything that waits. Safe to call at any time, also twice. */
export async function sendPictures(): Promise<void> {
  if (running) return;
  running = true;
  clearTimeout(timer);
  let problem: string | undefined;
  try {
    // Those added while sending are read in the next round.
    for (let round = true; round && !problem;) {
      round = false;
      for (const file of await readWaiting()) {
        const picture = state.waiting.find(({ key }) => key === file.key);
        if (!picture || picture.refused) continue;
        if (!navigator.onLine) {
          problem = NO_NETWORK;
          break;
        }
        round = true;
        set({ sending: true });
        const answer = await send(file);
        if (answer.ok) {
          settled.add(file.key);
          await dropFile(file.key);
          finish(picture);
          failures = 0;
        } else if (answer.problem === "refused") {
          const refused = answer.message;
          set({
            waiting: state.waiting.map((one) =>
              one.key === file.key ? { ...one, refused } : one,
            ),
          });
        } else {
          problem = answer.message;
          break;
        }
      }
    }
  } finally {
    running = false;
    if (state.sending || state.message !== problem) {
      set({ sending: false, message: problem });
    }
  }
  if (problem) {
    const wait = TRY_AGAIN_MS[Math.min(failures, TRY_AGAIN_MS.length - 1)];
    failures += 1;
    timer = setTimeout(() => void sendPictures(), wait);
  }
}

/** Gives up a picture that was not sent. */
export async function dropPicture(picture: WaitingPicture): Promise<void> {
  settled.add(picture.key);
  await dropFile(picture.key);
  URL.revokeObjectURL(picture.preview);
  set({ waiting: state.waiting.filter(({ key }) => key !== picture.key) });
}

/** A picture was taken away from its record: also what this page still remembers of it. */
export function forgetSent(record: string, id: string) {
  set({
    sent: {
      ...state.sent,
      [record]: (state.sent[record] ?? []).filter((one) => one.id !== id),
    },
    removed: new Set([...state.removed, `${record}:${id}`]),
  });
}

/** A picture as a screen shows it, whether it is on Drive or still on this phone. */
export type ShownPicture = {
  id: string;
  name: string;
  type: string;
  src: string;
  /** Set while it is on this phone only. */
  waiting?: WaitingPicture;
};

/** The pictures of a record: those of the list, and what happened since it was read. */
export function shownPictures(
  record: string,
  kept: Receipt[] | undefined,
  { sent, waiting, removed }: Outbox,
): ShownPicture[] {
  const pictures = new Map<string, ShownPicture>();
  for (const { id, name, mime_type } of [
    ...(kept ?? []),
    ...(sent[record] ?? []),
  ]) {
    if (removed.has(`${record}:${id}`)) continue;
    pictures.set(id, { id, name, type: mime_type, src: receiptPath(id) });
  }
  for (const picture of waiting) {
    if (!picture.records.includes(record) || pictures.has(picture.id)) continue;
    pictures.set(picture.id, {
      id: picture.id,
      name: picture.name,
      type: picture.type,
      src: picture.preview,
      waiting: picture,
    });
  }
  return [...pictures.values()];
}
