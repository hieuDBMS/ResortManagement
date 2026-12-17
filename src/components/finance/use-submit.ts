"use client";

import { useState, useTransition, type FormEvent } from "react";

import type { FormState } from "@/app/(manager)/finance/actions";

/**
 * Submits a form to a finance Server Action and keeps its result. Fields
 * stay as typed when the action reports an error (no automatic reset).
 */
export function useSubmit(
  action: (formData: FormData) => Promise<FormState>,
  onSuccess?: (state: FormState) => void,
) {
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await action(formData);
      setState(result);
      if (result.ok) onSuccess?.(result);
    });
  }

  return { state, pending, onSubmit, errors: state.errors ?? {} };
}
