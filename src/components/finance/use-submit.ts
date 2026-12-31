"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";

import type { FormState } from "@/app/(manager)/finance/actions";
import { forgetLoaded } from "@/lib/freshness";

const OFFLINE =
  "Đang mất mạng nên chưa lưu. Nội dung vẫn còn đây, hãy lưu lại khi có mạng.";
/** It may have been saved; the form's request id makes a second save safe (ADR 0010). */
const NO_ANSWER =
  "Mất kết nối khi đang lưu. Nội dung vẫn còn đây: hãy bấm lưu lại khi có mạng, khoản này sẽ không bị ghi trùng.";

/**
 * Submits a form to a finance Server Action and keeps its result. Fields
 * stay as typed when the action reports an error (no automatic reset), also
 * when the network fails: without the catch, the error page would replace the
 * screen and everything typed would be lost.
 */
export function useSubmit(
  action: (formData: FormData) => Promise<FormState>,
  onSuccess?: (state: FormState) => void,
) {
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();

  // Closing the page now would leave the person unsure whether it was saved.
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!navigator.onLine) {
      setState({ message: OFFLINE });
      return;
    }
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      let result: FormState;
      try {
        result = await action(formData);
      } catch {
        setState({ message: NO_ANSWER });
        return;
      }
      setState(result);
      if (result.ok) {
        forgetLoaded();
        onSuccess?.(result);
      }
    });
  }

  return {
    state,
    pending,
    /** The record may be in the database already: being saved, or no clear answer. */
    sent:
      pending ||
      Boolean(state.message && !state.errors && state.message !== OFFLINE),
    onSubmit,
    errors: state.errors ?? {},
  };
}
