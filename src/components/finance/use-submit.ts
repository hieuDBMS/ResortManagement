"use client";

import { useState, useTransition, type FormEvent } from "react";

import type { FormState } from "@/app/(manager)/finance/actions";

const OFFLINE =
  "Đang mất mạng nên chưa lưu. Nội dung vẫn còn đây, hãy lưu lại khi có mạng.";
/** The request may have reached the server: never send it again by itself. */
const NO_ANSWER =
  "Mất kết nối khi đang lưu, chưa rõ đã lưu được chưa. Mở danh sách ở thẻ khác để kiểm tra trước khi lưu lại, tránh ghi trùng.";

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
      if (result.ok) onSuccess?.(result);
    });
  }

  return { state, pending, onSubmit, errors: state.errors ?? {} };
}
