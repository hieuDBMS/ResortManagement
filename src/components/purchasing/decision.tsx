"use client";

import { ArrowRight, Check, Undo2, X } from "lucide-react";
import { useState, useTransition } from "react";

import type { FormState } from "@/app/(manager)/finance/actions";
import {
  decideRequest,
  deleteRequest,
} from "@/app/(manager)/purchasing/actions";
import { Field, FormMessage, SlowNote } from "@/components/finance/fields";
import { NavLink, NavPending } from "@/components/manager/nav-link";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { formatVND } from "@/lib/format";
import type { PurchaseRequest } from "@/lib/purchasing/types";
import { cn } from "@/lib/utils";

const OFFLINE = "Đang mất mạng nên chưa làm được. Hãy thử lại khi có mạng.";
/** Deciding names the version on screen, so a second try cannot decide twice. */
const NO_ANSWER =
  "Không kết nối được máy chủ. Tải lại trang để xem đã xong chưa, rồi thử lại.";

function useAction(onDone: (message?: string) => void) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  function run(action: () => Promise<FormState>) {
    if (!navigator.onLine) {
      setError(OFFLINE);
      return;
    }
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await action();
        if (state.ok) onDone(state.message);
        else setError(state.message);
      } catch {
        setError(NO_ANSWER);
      }
    });
  }
  return { error, pending, run };
}

/** On a phone: always in reach, above the tab bar. */
const BOTTOM_BAR =
  "max-lg:fixed max-lg:inset-x-0 max-lg:bottom-[var(--tab-bar)] max-lg:z-20 max-lg:mb-0 max-lg:border-t max-lg:bg-background max-lg:px-4 max-lg:py-3 print:hidden";

/** Another request that waits, and how many there are. */
export type NextRequest = { id: string; title: string; count: number };

/** After a decision, in the place of its buttons: on to the next one (FR-P07). */
export function NextRequestLink({ next }: { next: NextRequest }) {
  return (
    <div className={cn("space-y-2", BOTTOM_BAR)}>
      <p className="truncate text-sm text-muted-foreground">
        Còn {next.count} chờ duyệt: {next.title}
      </p>
      <Button asChild size="lg" className="relative w-full">
        <NavLink href={`/purchasing/${next.id}`}>
          Xem đề xuất tiếp theo
          <ArrowRight aria-hidden />
          <NavPending className="absolute right-3" />
        </NavLink>
      </Button>
    </div>
  );
}

/**
 * Approve or reject (FR-P03). Approving is one tap, because "Bỏ duyệt" takes it
 * back; rejecting asks why. On a phone the buttons stay above the tab bar.
 */
export function DecisionBar({
  request,
  onDone,
}: {
  request: PurchaseRequest;
  onDone: (message?: string) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const { error, pending, run } = useAction(onDone);
  const { id, version, status } = request;

  if (status !== "pending") {
    return (
      <div className="space-y-2 print:hidden">
        <FormMessage message={error} />
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => run(() => decideRequest(id, version, "pending"))}
        >
          <Undo2 aria-hidden />
          {status === "approved" ? "Bỏ duyệt" : "Xét lại"}
        </Button>
      </div>
    );
  }
  return (
    <div className={cn("space-y-2", BOTTOM_BAR)}>
      <FormMessage message={error} />
      <SlowNote pending={pending} />
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Button
          variant="outline"
          size="lg"
          disabled={pending}
          onClick={() => setRejecting(true)}
        >
          <X aria-hidden />
          Từ chối
        </Button>
        <Button
          size="lg"
          disabled={pending}
          onClick={() => run(() => decideRequest(id, version, "approved"))}
        >
          <Check aria-hidden />
          {pending ? "Đang duyệt..." : "Duyệt"}
        </Button>
      </div>
      {rejecting ? (
        <RejectDialog
          request={request}
          onClose={() => setRejecting(false)}
          onDone={(message) => {
            setRejecting(false);
            onDone(message);
          }}
        />
      ) : null}
    </div>
  );
}

function RejectDialog({
  request,
  onClose,
  onDone,
}: {
  request: PurchaseRequest;
  onClose: () => void;
  onDone: (message?: string) => void;
}) {
  const [note, setNote] = useState("");
  const { error, pending, run } = useAction(onDone);
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Từ chối {request.number}?</DialogTitle>
          <DialogDescription>
            {request.created_by_name ?? "Người lập"} sẽ thấy lý do, sửa lại rồi
            gửi lại được.
          </DialogDescription>
        </DialogHeader>
        <form
          id="reject-request"
          onSubmit={(event) => {
            event.preventDefault();
            run(() =>
              decideRequest(request.id, request.version, "rejected", note),
            );
          }}
        >
          <Field id="decision_note" label="Lý do từ chối">
            <Textarea
              id="decision_note"
              rows={3}
              maxLength={500}
              placeholder="Ví dụ: tìm chỗ rẻ hơn, hoặc giảm còn 5 cái"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
        </form>
        <FormMessage message={error} />
        <SlowNote pending={pending} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Quay lại
          </Button>
          <Button
            type="submit"
            form="reject-request"
            variant="destructive"
            disabled={pending || !note.trim()}
          >
            {pending ? "Đang gửi..." : "Từ chối đề xuất"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteRequestDialog({
  request,
  onClose,
  onDone,
}: {
  request: PurchaseRequest;
  onClose: () => void;
  onDone: (message?: string) => void;
}) {
  const { error, pending, run } = useAction(onDone);
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Xóa đề xuất {request.number}?</DialogTitle>
          <DialogDescription>
            {request.title} · {formatVND(request.total_amount)}. Xóa rồi không
            khôi phục được.
          </DialogDescription>
        </DialogHeader>
        <FormMessage message={error} />
        <SlowNote pending={pending} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Quay lại
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => run(() => deleteRequest(request.id))}
          >
            {pending ? "Đang xóa..." : "Xóa"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
