"use client";

import { useEffect, useEffectEvent, useState } from "react";

import {
  fetchAlerts,
  alertKey,
  type RequestAlert,
} from "@/lib/purchasing/alerts";

/** Each check costs server time (ADR 0020). */
const CHECK_MS = 60_000;
/** Going back and forth between tabs does not ask every time. */
const PAUSE_MS = 15_000;

const NONE: RequestAlert[] = [];
const keysOf = (rows: RequestAlert[] | null) => rows?.map(alertKey).join(" ");

/**
 * The requests the bell tells about, checked every minute while the screen is in view and
 * at once on coming back to it. `initial` comes from the server and is null when
 * it could not be read; a newer one, after a decision, replaces what is here.
 */
export function useRequestAlerts(
  initial: RequestAlert[] | null,
  /** Somebody else sent or decided a request. */
  onChanged: () => void,
): RequestAlert[] {
  const [state, setState] = useState({ initial, rows: initial });
  if (state.initial !== initial) {
    setState({ initial, rows: initial ?? state.rows });
  }
  const receive = useEffectEvent((rows: RequestAlert[]) => {
    if (keysOf(rows) === keysOf(state.rows)) return;
    setState({ initial, rows });
    onChanged();
  });

  useEffect(() => {
    let stopped = false;
    let last = initial ? Date.now() : 0;

    async function check() {
      if (document.hidden || !navigator.onLine) return;
      if (Date.now() - last < PAUSE_MS) return;
      last = Date.now();
      const rows = await fetchAlerts();
      // Stopped: the server sent a newer list, perhaps after a decision.
      if (rows && !stopped) receive(rows);
    }
    const look = () => void check();

    look();
    const timer = setInterval(look, CHECK_MS);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("online", look);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("online", look);
    };
  }, [initial]);

  return state.rows ?? NONE;
}
