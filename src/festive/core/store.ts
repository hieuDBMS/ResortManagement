"use client";

import { useSyncExternalStore } from "react";

import { CHOICE_KEY, activeThemeId, vietnamDay } from "@/festive/core/season";
import type { FestiveArt, FestiveChoice } from "@/festive/core/types";
import { FESTIVE_THEMES } from "@/festive/registry";

type FestiveState = {
  choice: FestiveChoice;
  /** The theme that is on; null for none, and until the browser has looked. */
  themeId: string | null;
  /** Null while it loads. The colours are there already (festiveScript). */
  art: FestiveArt | null;
  today: string;
};

const INITIAL: FestiveState = {
  choice: "auto",
  themeId: null,
  art: null,
  today: "",
};

let state = INITIAL;
const listeners = new Set<() => void>();

function set(change: Partial<FestiveState>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

/** Storage can be switched off in a private window: the choice then lasts until reload. */
function readChoice(): FestiveChoice {
  try {
    return localStorage.getItem(CHOICE_KEY) ?? "auto";
  } catch {
    return state.choice;
  }
}

function update(choice: FestiveChoice) {
  const today = vietnamDay(Date.now());
  const themeId = activeThemeId(FESTIVE_THEMES, choice, today);
  const root = document.documentElement;
  if (themeId) root.setAttribute("data-festive", themeId);
  else root.removeAttribute("data-festive");

  const same = themeId === state.themeId;
  const art = same ? state.art : null;
  if (!same || choice !== state.choice || today !== state.today)
    set({ choice, today, themeId, art });
  if (!themeId || art) return;
  FESTIVE_THEMES.find((theme) => theme.id === themeId)
    ?.load()
    .then((loaded) => {
      if (state.themeId === themeId && !state.art) set({ art: loaded });
    })
    // No network: only the pictures are missing. Tried again on the next return.
    .catch(() => {});
}

/** Another tab changed the choice, or the day changed while the tab was away. */
const look = () => update(readChoice());

function onVisibilityChange() {
  if (!document.hidden) look();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener("storage", look);
    document.addEventListener("visibilitychange", onVisibilityChange);
    look();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener("storage", look);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };
}

export function useFestive(): FestiveState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => INITIAL,
  );
}

/** Remembered in this browser only. */
export function chooseFestive(choice: FestiveChoice) {
  try {
    localStorage.setItem(CHOICE_KEY, choice);
  } catch {
    // Still holds until the page is loaded again.
  }
  update(choice);
}
