"use client";

import type { ReceiptOwner } from "@/lib/receipts/types";

/**
 * Pictures of bills that this phone has not sent yet, in IndexedDB: localStorage has no
 * room for them (ADR 0026). They stay there when the app is closed. Without storage
 * (a private window, or it is full) they last while the page is open.
 */

export type WaitingFile = {
  /** One picture can go to several records, each time on its own. */
  key: string;
  /** Chosen here, so that sending it twice keeps it once. */
  id: string;
  owner: ReceiptOwner;
  records: string[];
  name: string;
  type: string;
  /** Not a Blob: Safari has lost those from IndexedDB. */
  bytes: ArrayBuffer;
  /** When it was taken, to send the oldest first. */
  at: number;
};

const STORE = "waiting";
const memory = new Map<string, WaitingFile>();

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("receipts", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { keyPath: "key" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("blocked"));
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await database();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      // Only a finished transaction is on the disk.
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

/** False when it only lasts while the page is open. */
export async function putFile(file: WaitingFile): Promise<boolean> {
  try {
    await run("readwrite", (store) => store.put(file));
    return true;
  } catch {
    memory.set(file.key, file);
    return false;
  }
}

export async function dropFile(key: string): Promise<void> {
  memory.delete(key);
  await run("readwrite", (store) => store.delete(key)).catch(() => {});
}

/** The oldest first. */
export async function waitingFiles(): Promise<WaitingFile[]> {
  const stored = await run<WaitingFile[]>("readonly", (store) =>
    store.getAll(),
  ).catch(() => []);
  return [...stored, ...memory.values()].sort((a, b) => a.at - b.at);
}
