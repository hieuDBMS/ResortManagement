"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

import {
  clearDraft,
  readDraft,
  writeDraft,
  type Draft,
} from "@/lib/finance/drafts";
import type { ScanKind } from "@/lib/finance/scan";

const WRITE_AFTER_MS = 400;

/**
 * Keeps what is typed in a new record until it is saved (NFR-10), and offers
 * it again the next time the form opens. `ref` is an element around the form,
 * which also needs `onChange`. `filled` means that a photo filled the form.
 */
export function useDraft(
  ref: RefObject<HTMLElement | null>,
  kind: ScanKind,
  { enabled, filled }: { enabled: boolean; filled: boolean },
) {
  const typed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [offered, setOffered] = useState<Draft | null>(() =>
    enabled ? readDraft(kind) : null,
  );
  const [restored, setRestored] = useState<Draft | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const write = () => {
      clearTimeout(timer.current);
      const form = ref.current?.querySelector("form");
      if ((typed.current || filled) && form) writeDraft(kind, form);
    };
    // The last moment a phone gives a page before it may close it.
    const onHide = () => {
      if (document.hidden) write();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", write);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", write);
    };
  }, [ref, kind, enabled, filled]);

  function onChange() {
    if (!enabled) return;
    typed.current = true;
    setOffered(null);
    clearTimeout(timer.current);
    // After React has updated the hidden fields that follow from the typing.
    timer.current = setTimeout(() => {
      const form = ref.current?.querySelector("form");
      if (form) writeDraft(kind, form);
    }, WRITE_AFTER_MS);
  }

  /** The record is saved, or the draft is not wanted. */
  function clear() {
    clearTimeout(timer.current);
    typed.current = false;
    setOffered(null);
    clearDraft(kind);
  }

  function restore() {
    typed.current = true;
    setRestored(offered);
    setOffered(null);
  }

  return { onChange, offered, restored, restore, clear };
}
