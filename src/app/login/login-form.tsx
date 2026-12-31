"use client";

import { useActionState, useEffect } from "react";

import { signIn, type SignInState } from "@/app/login/actions";
import { useOfflineGuard } from "@/components/offline-guard";
import { Field } from "@/components/staff-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clearAttendanceDrafts } from "@/lib/attendance/draft";
import { clearAllDrafts } from "@/lib/finance/drafts";
import { forgetCopies } from "@/lib/fish/keep";
import { clearInventoryDrafts } from "@/lib/inventory/document-draft";
import { clearPurchaseDraft } from "@/lib/purchasing/draft";

export function LoginForm() {
  const [state, action, pending] = useActionState<SignInState, FormData>(
    signIn,
    {},
  );

  const { guard, offlineMessage } = useOfflineGuard();
  const error = offlineMessage ?? state.error;
  useEffect(() => {
    clearAllDrafts();
    clearAttendanceDrafts();
    clearInventoryDrafts();
    clearPurchaseDraft();
    // Fish that was weighed without a network waits for the next sign-in.
    forgetCopies();
  }, []);

  return (
    <form
      action={(formData) => {
        // The screen that a link sent by a colleague was about.
        const next = new URLSearchParams(window.location.search).get("next");
        if (next) formData.set("next", next);
        action(formData);
      }}
      onSubmit={guard}
      className="space-y-4"
    >
      <Field id="email" label="Email hoặc tên đăng nhập">
        <Input
          id="email"
          name="email"
          type="text"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          defaultValue={state.email}
          required
        />
      </Field>
      <Field id="password" label="Mật khẩu">
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Đang đăng nhập..." : "Đăng nhập"}
      </Button>
    </form>
  );
}
