"use client";

import { useActionState, useEffect } from "react";

import { signIn, type SignInState } from "@/app/login/actions";
import { useOfflineGuard } from "@/components/offline-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
      <div className="space-y-2">
        <Label htmlFor="email">Email hoặc tên đăng nhập</Label>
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
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Mật khẩu</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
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
