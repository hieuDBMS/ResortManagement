"use client";

import { useCallback, useEffect, useState } from "react";

import type { MenuOrder } from "@/lib/menu/types";
import { createClient } from "@/lib/supabase/client";

/**
 * The orders of the last day as they come in (FR-Q09), straight from the database, so a busy
 * evening costs the app's server nothing (NFR-12). Supabase Realtime tells of an order at once.
 * It says "subscribed" up to a few seconds before it follows the table, above all when nobody
 * was connected for a while, and what comes in between is never sent. So the channel counts as
 * live only once the database confirms it; the orders are read again at that moment, and until
 * then every few seconds.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
/** Between two questions while nobody tells us of new orders. */
export const ASK_MS = 4_000;
/** The same while the channel is live: it can go quiet without saying so. */
export const CHECK_MS = 20_000;
/** Before the channel is tried again, longer each time. */
const RETRY_MS = [1_000, 3_000, 10_000, 30_000];
/** An order may be written down a little after the time that it bears. */
const OVERLAP_MS = 60_000;

/** `rows` over the orders that are there; the same list when nothing is new. */
export function mergeOrders(
  current: MenuOrder[] | null,
  rows: MenuOrder[],
  now: number,
): MenuOrder[] {
  const recent = (order: MenuOrder) =>
    now - Date.parse(order.created_at) < DAY_MS;
  const byId = new Map((current ?? []).map((order) => [order.id, order]));
  const news = rows.filter((row) => {
    const old = byId.get(row.id);
    return recent(row) && (!old || old.updated_at < row.updated_at);
  });
  if (current && news.length === 0 && current.every(recent)) return current;
  for (const row of news) byId.set(row.id, row);
  return [...byId.values()]
    .filter(recent)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function useLiveOrders() {
  const [orders, setOrders] = useState<MenuOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Null until the first answer: connecting is not yet a fault. */
  const [live, setLive] = useState<boolean | null>(null);

  const merge = useCallback(
    (rows: MenuOrder[]) =>
      setOrders((current) => mergeOrders(current, rows, Date.now())),
    [],
  );

  useEffect(() => {
    const supabase = createClient();
    type Channel = ReturnType<typeof supabase.channel>;
    let stopped = false;
    let channel: Channel | null = null;
    let following = false;
    let tries = 0;
    let newest = "";
    let next: ReturnType<typeof setTimeout> | undefined;
    let again: ReturnType<typeof setTimeout> | undefined;

    async function load() {
      // By the hour, so that the question stays the same while nothing is new and the
      // browser need not ask for leave each time (CORS).
      const day = Math.floor((Date.now() - DAY_MS) / HOUR_MS) * HOUR_MS;
      let query = supabase
        .from("menu_orders")
        .select("*")
        .gte("created_at", new Date(day).toISOString());
      if (newest) {
        query = query.gte(
          "updated_at",
          new Date(Date.parse(newest) - OVERLAP_MS).toISOString(),
        );
      }
      const { data, error: failed } = await query
        .order("created_at", { ascending: false })
        .limit(500);
      if (stopped) return;
      if (failed) {
        setError(`Chưa đọc được đơn: ${failed.message}`);
        return;
      }
      setError(null);
      const rows = data as unknown as MenuOrder[];
      for (const { updated_at } of rows) {
        if (updated_at > newest) newest = updated_at;
      }
      merge(rows);
    }

    function plan() {
      clearTimeout(next);
      next = setTimeout(
        async () => {
          if (!document.hidden) await load();
          if (!stopped) plan();
        },
        following ? CHECK_MS : ASK_MS,
      );
    }

    function follow(on: boolean) {
      following = on;
      setLive(on);
      // Also what came while nobody told us.
      void load();
      plan();
    }

    function lost(mine: Channel) {
      if (stopped || channel !== mine) return;
      channel = null;
      void supabase.removeChannel(mine);
      follow(false);
      clearTimeout(again);
      again = setTimeout(
        () => void listen(),
        RETRY_MS[Math.min(tries, RETRY_MS.length - 1)],
      );
      tries += 1;
    }

    // Realtime checks the reader's rights with the token it was given when the channel
    // joined. Joined before the session is read, it reads as a stranger: every order
    // then comes as "401 Unauthorized" and the screen hears nothing. So the token
    // first, and again whenever it is renewed.
    const { data: auth } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (session) void supabase.realtime.setAuth(session.access_token);
      },
    );
    async function listen() {
      clearTimeout(again);
      const { data } = await supabase.auth.getSession();
      if (stopped || channel) return;
      if (data.session) {
        await supabase.realtime.setAuth(data.session.access_token);
      }
      if (stopped || channel) return;
      // A name of its own each time: one that is still being left cannot be joined again.
      const mine = supabase.channel(`kitchen-orders-${Date.now()}`, {
        config: { postgres_changes_options: { wait: true } },
      });
      channel = mine;
      mine
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "menu_orders" },
          (payload) => {
            if (stopped || channel !== mine) return;
            // Refused by Realtime.
            if (payload.errors?.length) return lost(mine);
            if (payload.new && "id" in payload.new) {
              merge([payload.new as unknown as MenuOrder]);
            }
          },
        )
        .on(
          "system",
          {},
          ({ extension, status }: { extension?: string; status?: string }) => {
            if (stopped || channel !== mine) return;
            if (extension !== "postgres_changes") return;
            if (status !== "ok") return lost(mine);
            tries = 0;
            follow(true);
          },
        )
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") lost(mine);
        });
    }

    const back = () => {
      if (document.hidden) return;
      void load();
      if (!channel) void listen();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    void load();
    void listen();
    plan();
    return () => {
      stopped = true;
      clearTimeout(next);
      clearTimeout(again);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
      auth.subscription.unsubscribe();
      if (channel) void supabase.removeChannel(channel);
    };
  }, [merge]);

  return { orders, error, live, merge };
}
