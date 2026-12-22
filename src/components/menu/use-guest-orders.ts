"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { OrderLine, OrderStatus } from "@/lib/menu/types";
import { readStored, useStoredText } from "@/lib/stored";
import { createClient } from "@/lib/supabase/client";

/**
 * The guest's own orders, what was in them and what the kitchen did with them (FR-Q05,
 * FR-Q17). Remembered in this browser for the QR code; asked of the database directly,
 * so it costs the app's server nothing (NFR-12). What the phone kept when sending is
 * shown at once; the database's copy, as the kitchen got it, replaces it.
 */

export type GuestOrder = {
  id: string;
  number: number;
  status: OrderStatus;
  created_at: string;
  /** What was ordered; missing for orders kept before FR-Q17 until the database answers. */
  total?: number;
  lines?: OrderLine[];
  note?: string | null;
  guest_name?: string | null;
  cancel_reason?: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** 150 phones asking every 30 s is 5 small reads a second: nothing for Postgres. */
const EVERY_MS = 30_000;
const storageKey = (token: string) => `menu-orders:${token}`;

/** The orders kept for this code, without those older than a day. */
export function parseOrders(text: string | null, now: number): GuestOrder[] {
  try {
    const list = JSON.parse(text ?? "[]") as GuestOrder[];
    return Array.isArray(list)
      ? list
          .filter(
            (order) =>
              typeof order?.id === "string" &&
              Number.isInteger(order.number) &&
              now - Date.parse(order.created_at) < DAY_MS,
          )
          .map((order) =>
            Array.isArray(order.lines) ? order : { ...order, lines: undefined },
          )
      : [];
  } catch {
    return [];
  }
}

const waiting = (orders: GuestOrder[]) =>
  orders.some((order) => order.status === "new" || order.status === "printed");

export function useGuestOrders(token: string) {
  const [stored, setStored] = useStoredText(storageKey(token));
  const [now] = useState(() => Date.now());
  const orders = useMemo(() => parseOrders(stored, now), [stored, now]);

  const save = useCallback(
    (next: GuestOrder[]) => setStored(JSON.stringify(next.slice(0, 20))),
    [setStored],
  );
  const add = useCallback(
    (order: GuestOrder) =>
      save([order, ...orders.filter((o) => o.id !== order.id)]),
    [orders, save],
  );

  const pending = waiting(orders);
  const ids = orders.map((order) => order.id).join(",");

  useEffect(() => {
    if (!ids) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const supabase = createClient();

    async function look() {
      const { data } = await supabase.rpc(
        "menu_order_status",
        { p_token: token, p_ids: ids.split(",") },
        { get: true },
      );
      if (stopped || !data) return;
      const current = parseOrders(readStored(storageKey(token)), Date.now());
      save(
        current.map((order) => {
          const fresh = data.find((row) => row.id === order.id);
          return fresh
            ? {
                ...order,
                status: fresh.status,
                total: fresh.total,
                lines: Array.isArray(fresh.lines)
                  ? (fresh.lines as OrderLine[])
                  : order.lines,
                note: fresh.note,
                guest_name: fresh.guest_name,
                cancel_reason: fresh.cancel_reason,
              }
            : order;
        }),
      );
    }
    // Only while the kitchen is still at work: a served order does not change.
    function plan() {
      clearTimeout(timer);
      if (stopped || document.hidden || !pending) return;
      timer = setTimeout(() => look().finally(plan), EVERY_MS);
    }
    const onVisible = () => {
      if (document.hidden) return;
      look().finally(plan);
    };
    document.addEventListener("visibilitychange", onVisible);
    // Once on opening, for the dishes as the kitchen got them and what happened since.
    look().finally(plan);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pending, ids, token, save]);

  return { orders, add };
}
