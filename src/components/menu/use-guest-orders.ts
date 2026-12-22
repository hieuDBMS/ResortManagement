"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { OrderStatus } from "@/lib/menu/types";
import { readStored, useStoredText } from "@/lib/stored";
import { createClient } from "@/lib/supabase/client";

/**
 * The guest's own orders and what the kitchen did with them (FR-Q05). Remembered in
 * this browser for the QR code; asked of the database directly, so it costs the app's
 * server nothing (NFR-12).
 */

export type GuestOrder = {
  id: string;
  number: number;
  status: OrderStatus;
  created_at: string;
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
      ? list.filter(
          (order) =>
            typeof order?.id === "string" &&
            Number.isInteger(order.number) &&
            now - Date.parse(order.created_at) < DAY_MS,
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
    if (!pending) return;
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
          return fresh ? { ...order, status: fresh.status } : order;
        }),
      );
    }
    function plan() {
      clearTimeout(timer);
      if (stopped || document.hidden) return;
      timer = setTimeout(() => look().finally(plan), EVERY_MS);
    }
    const onVisible = () => {
      if (document.hidden) return;
      look().finally(plan);
    };
    document.addEventListener("visibilitychange", onVisible);
    plan();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pending, ids, token, save]);

  return { orders, add };
}
