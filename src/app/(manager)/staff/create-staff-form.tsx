"use client";

import { UserPlus } from "lucide-react";
import { useActionState } from "react";

import {
  createStaffAccount,
  type CreateStaffState,
} from "@/app/(manager)/staff/actions";
import { useOfflineGuard } from "@/components/offline-guard";
import { errorProps, Field, RoleSelect } from "@/components/staff-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { MIN_PASSWORD_LENGTH } from "@/lib/staff";

/** "Add staff" button and side sheet with the new-account form (FR-A06). */
export function CreateStaffSheet() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button>
          <UserPlus aria-hidden />
          Thêm nhân viên
        </Button>
      </SheetTrigger>
      <SheetContent className="gap-0">
        <SheetHeader className="border-b">
          <SheetTitle>Thêm nhân viên</SheetTitle>
          <SheetDescription>
            Tài khoản được kích hoạt ngay, không cần xác nhận email. Gửi tên
            đăng nhập và mật khẩu cho nhân viên.
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-4">
          <CreateStaffForm />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function CreateStaffForm() {
  const [state, action, pending] = useActionState<CreateStaffState, FormData>(
    createStaffAccount,
    {},
  );
  const values = state.values ?? {};
  const errors = state.errors ?? {};
  const { guard, offlineMessage } = useOfflineGuard();
  const ok = state.ok && !offlineMessage;
  const message = offlineMessage ?? state.message;

  return (
    // A new key after each success clears the fields for the next account.
    <form
      key={state.ok ? state.message : "form"}
      action={action}
      onSubmit={guard}
      className="space-y-4 px-4 pb-4"
    >
      <Field id="full_name" label="Họ tên" error={errors.full_name}>
        <Input
          id="full_name"
          name="full_name"
          autoComplete="off"
          defaultValue={values.full_name}
          {...errorProps("full_name", errors.full_name)}
          required
        />
      </Field>

      <Field id="email" label="Email hoặc tên đăng nhập" error={errors.email}>
        <Input
          id="email"
          name="email"
          type="text"
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Ví dụ: lan.nguyen"
          defaultValue={values.email}
          {...errorProps("email", errors.email)}
          required
        />
      </Field>

      <Field id="phone" label="Điện thoại (không bắt buộc)">
        <Input
          id="phone"
          name="phone"
          type="tel"
          autoComplete="off"
          defaultValue={values.phone}
        />
      </Field>

      <Field id="role" label="Vai trò" error={errors.role}>
        <RoleSelect
          id="role"
          name="role"
          defaultValue={values.role ?? "receptionist"}
          {...errorProps("role", errors.role)}
        />
      </Field>

      <Field id="password" label="Mật khẩu ban đầu" error={errors.password}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          {...errorProps("password", errors.password)}
          required
        />
      </Field>

      {message ? (
        <p
          role={ok ? "status" : "alert"}
          className={
            ok ? "text-sm text-foreground" : "text-sm text-destructive"
          }
        >
          {message}
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Đang tạo..." : "Tạo tài khoản"}
      </Button>
    </form>
  );
}
