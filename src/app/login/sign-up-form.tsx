"use client";

import { useActionState } from "react";

import { signUp, type SignUpState } from "@/app/login/actions";
import { useOfflineGuard } from "@/components/offline-guard";
import { errorProps, Field, RoleSelect } from "@/components/staff-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MIN_PASSWORD_LENGTH, SIGN_UP_ROLES } from "@/lib/staff";

/** Staff self sign-up; the account waits for a manager's approval (FR-A08). */
export function SignUpForm() {
  const [state, action, pending] = useActionState<SignUpState, FormData>(
    signUp,
    {},
  );

  const { guard, offlineMessage } = useOfflineGuard();

  if (state.ok) {
    return (
      <p role="status" className="rounded-md border bg-muted/40 p-3 text-sm">
        {state.message}
      </p>
    );
  }

  const values = state.values ?? {};
  const errors = state.errors ?? {};
  const message = offlineMessage ?? state.message;

  return (
    <form action={action} onSubmit={guard} className="space-y-4">
      <Field id="su-full_name" label="Họ tên" error={errors.full_name}>
        <Input
          id="su-full_name"
          name="full_name"
          autoComplete="name"
          defaultValue={values.full_name}
          {...errorProps("su-full_name", errors.full_name)}
          required
        />
      </Field>

      <Field id="su-email" label="Email" error={errors.email}>
        <Input
          id="su-email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={values.email}
          {...errorProps("su-email", errors.email)}
          required
        />
      </Field>

      <Field id="su-phone" label="Điện thoại (không bắt buộc)">
        <Input
          id="su-phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          defaultValue={values.phone}
        />
      </Field>

      <Field id="su-role" label="Vai trò" error={errors.role}>
        <RoleSelect
          id="su-role"
          roles={SIGN_UP_ROLES}
          name="role"
          defaultValue={values.role ?? "receptionist"}
          {...errorProps("su-role", errors.role)}
        />
      </Field>

      <Field id="su-password" label="Mật khẩu" error={errors.password}>
        <Input
          id="su-password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          {...errorProps("su-password", errors.password)}
          required
        />
      </Field>

      <Field
        id="su-password_confirm"
        label="Nhập lại mật khẩu"
        error={errors.password_confirm}
      >
        <Input
          id="su-password_confirm"
          name="password_confirm"
          type="password"
          autoComplete="new-password"
          {...errorProps("su-password_confirm", errors.password_confirm)}
          required
        />
      </Field>

      {message ? (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Tài khoản cần quản lý duyệt trước khi đăng nhập. Không cần xác nhận
        email.
      </p>

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Đang gửi..." : "Đăng ký"}
      </Button>
    </form>
  );
}
