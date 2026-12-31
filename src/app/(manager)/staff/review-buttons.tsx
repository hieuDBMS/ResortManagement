"use client";

import { startTransition, useActionState } from "react";

import {
  approveSignUp,
  rejectSignUp,
  type ReviewState,
} from "@/app/(manager)/staff/actions";
import { ask } from "@/components/manager/ask";
import { useOfflineGuard } from "@/components/offline-guard";
import { Button } from "@/components/ui/button";

/** Approve / reject buttons for one pending sign-up (FR-A08). */
export function ReviewButtons({ id, email }: { id: string; email: string }) {
  const [approved, approve, approving] = useActionState<ReviewState, FormData>(
    approveSignUp,
    {},
  );
  const [rejected, reject, rejecting] = useActionState<ReviewState, FormData>(
    rejectSignUp,
    {},
  );
  const { guard, offlineMessage } = useOfflineGuard();
  const result: ReviewState = offlineMessage
    ? { message: offlineMessage }
    : rejected.message
      ? rejected
      : approved;
  const busy = approving || rejecting;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex justify-end gap-2">
        <form action={approve} onSubmit={guard}>
          <input type="hidden" name="id" value={id} />
          <Button
            type="submit"
            size="sm"
            disabled={busy}
            aria-label={`Duyệt ${email}`}
          >
            {approving ? "Đang duyệt..." : "Duyệt"}
          </Button>
        </form>
        <form
          action={reject}
          onSubmit={async (event) => {
            const form = new FormData(event.currentTarget);
            if (!guard(event)) return;
            event.preventDefault();
            const sure = await ask({
              title: "Từ chối và xóa tài khoản này?",
              text: `${email}. Không thể hoàn tác.`,
              yes: "Từ chối và xóa",
              destructive: true,
            });
            if (sure) startTransition(() => reject(form));
          }}
        >
          <input type="hidden" name="id" value={id} />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={busy}
            aria-label={`Từ chối và xóa ${email}`}
          >
            {rejecting ? "Đang xóa..." : "Từ chối"}
          </Button>
        </form>
      </div>
      {result.message ? (
        <p
          role={result.ok ? "status" : "alert"}
          className={
            result.ok
              ? "text-xs text-muted-foreground"
              : "text-xs text-destructive"
          }
        >
          {result.message}
        </p>
      ) : null}
    </div>
  );
}
