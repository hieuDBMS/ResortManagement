"use client";

import { useSyncExternalStore } from "react";

import { pieces } from "@/lib/menu/escpos";

/**
 * The kitchen's Bluetooth printer (FR-Q08), through Web Bluetooth: Chrome or Edge on
 * Android, Windows, macOS and ChromeOS. Safari on iPhone and iPad has no Bluetooth for
 * web pages; there the browser's own print is used. Bluetooth LE printers only:
 * a printer that pairs only as "classic" Bluetooth needs the browser's print.
 */

/**
 * Services of the usual ESC/POS printers (Xprinter, GOOJPRT, Rongta, MUNBYN, ...).
 * The browser only lets the page use services named here.
 */
const PRINTER_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ae30-0000-1000-8000-00805f9b34fb",
  "0000fee7-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
];

export type PrinterState = {
  status: "none" | "connecting" | "ready" | "printing" | "lost";
  name: string | null;
  error: string | null;
};

let state: PrinterState = { status: "none", name: null, error: null };
let device: BluetoothDevice | null = null;
let output: BluetoothRemoteGATTCharacteristic | null = null;
/** Bytes per write; smaller after a printer refuses a long one. */
let pieceSize = 180;
/** One job at a time: two tickets must not mix on the paper. */
let queue: Promise<unknown> = Promise.resolve();

const listeners = new Set<() => void>();
function set(change: Partial<PrinterState>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

export const bluetoothAvailable = () =>
  typeof navigator !== "undefined" && "bluetooth" in navigator;

/** It does not change while the page is open. */
const noChange = () => () => {};

/**
 * The same for a screen. The server cannot know, so it says yes and the button of
 * an iPhone is switched off once the page runs; read during render, the page of the
 * server and the one of the browser would differ.
 */
export const useBluetooth = () =>
  useSyncExternalStore(noChange, bluetoothAvailable, () => true);

function onDisconnected() {
  output = null;
  set({ status: "lost" });
}

async function findOutput(server: BluetoothRemoteGATTServer) {
  for (const uuid of PRINTER_SERVICES) {
    let service: BluetoothRemoteGATTService;
    try {
      service = await server.getPrimaryService(uuid);
    } catch {
      continue;
    }
    const characteristics = await service.getCharacteristics();
    const writable = characteristics.find(
      (c) => c.properties.write || c.properties.writeWithoutResponse,
    );
    if (writable) return writable;
  }
  return null;
}

async function open(target: BluetoothDevice) {
  set({ status: "connecting", name: target.name ?? "Máy in", error: null });
  const server = await target.gatt!.connect();
  const found = await findOutput(server);
  if (!found) {
    server.disconnect();
    throw new Error(
      "Máy này không nhận lệnh in qua Bluetooth LE. Dùng nút “In bằng trình duyệt”.",
    );
  }
  output = found;
  set({ status: "ready" });
}

/** Asks the user to pick the printer. Must run from a tap. */
export async function connectPrinter() {
  if (!bluetoothAvailable()) {
    set({
      error:
        "Trình duyệt này không có Bluetooth cho trang web. Dùng Chrome trên Android hoặc máy tính, hoặc “In bằng trình duyệt”.",
    });
    return;
  }
  try {
    const picked = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: PRINTER_SERVICES,
    });
    device?.removeEventListener("gattserverdisconnected", onDisconnected);
    device = picked;
    device.addEventListener("gattserverdisconnected", onDisconnected);
    await open(device);
  } catch (error) {
    // Closing the picker is not an error.
    if ((error as DOMException)?.name === "NotFoundError") {
      set({ status: output ? "ready" : "none" });
      return;
    }
    set({ status: "none", error: messageOf(error) });
  }
}

/** The printer that was on: no picker, the browser still knows it. */
async function reconnect() {
  if (!device) throw new Error("Chưa chọn máy in.");
  await open(device);
}

export function disconnectPrinter() {
  device?.removeEventListener("gattserverdisconnected", onDisconnected);
  device?.gatt?.disconnect();
  device = null;
  output = null;
  set({ status: "none", name: null, error: null });
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function write(data: Uint8Array<ArrayBuffer>) {
  for (const piece of pieces(data, pieceSize)) {
    const characteristic = output;
    if (!characteristic) throw new Error("Máy in đã ngắt kết nối.");
    try {
      if (characteristic.properties.write) {
        await characteristic.writeValueWithResponse(piece);
      } else {
        await characteristic.writeValueWithoutResponse(piece);
        // No answer to wait for: give the printer's small memory time.
        await pause(12);
      }
    } catch (error) {
      if (pieceSize <= 20) throw error;
      // The printer takes shorter writes only: send the rest in those.
      pieceSize = 20;
      const sent = piece.byteOffset - data.byteOffset;
      return write(data.subarray(sent));
    }
  }
}

/** Prints the bytes, after the jobs before them. Connects again once if the printer went away. */
export function printBytes(data: Uint8Array<ArrayBuffer>): Promise<void> {
  const job = queue.then(async () => {
    set({ status: "printing", error: null });
    try {
      if (!output) await reconnect();
      await write(data);
      set({ status: "ready" });
    } catch (error) {
      set({ status: output ? "ready" : "lost", error: messageOf(error) });
      throw error;
    }
  });
  queue = job.catch(() => {});
  return job;
}

function messageOf(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.startsWith("Máy") || text.startsWith("Chưa")
    ? text
    : `Không in được: ${text}`;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const INITIAL = state;
export function usePrinter(): PrinterState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => INITIAL,
  );
}
