"use client";

import { RotateCw } from "lucide-react";

import { ask } from "@/components/manager/ask";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import type { LotState, LotStore, SyncStatus } from "@/lib/fish/store";
import type { Labelled } from "@/lib/domain";

const LABELS: Record<SyncStatus, Labelled> = {
  saved: { label: "Đã lưu", tone: "good" },
  sending: { label: "Đang gửi", tone: "info" },
  waiting: { label: "Chờ mạng", tone: "warning" },
  refused: { label: "Chưa gửi được", tone: "critical" },
  "signed-out": { label: "Cần đăng nhập", tone: "critical" },
};

/** Whether what is on the screen is on the server too. */
export function SyncBadge({ state: { status, unsent } }: { state: LotState }) {
  const { label, tone } = LABELS[status];
  const counted = unsent > 0 && status !== "sending";
  return (
    <span
      role="status"
      title={
        status === "waiting"
          ? "Đã ghi trong máy này. Có mạng là tự gửi, không cần làm gì."
          : undefined
      }
    >
      <StatusBadge
        label={counted ? `${label} (${unsent})` : label}
        tone={tone}
      />
    </span>
  );
}

/** What stops the sending and needs a person: said in full, with the way out. */
export function SyncProblem({
  state,
  store,
}: {
  state: LotState;
  store: LotStore | null;
}) {
  if (!state.safe) {
    return (
      <Problem>
        Máy này không cho lưu tạm (cửa sổ ẩn danh hoặc hết bộ nhớ). Đừng đóng
        trang khi chưa báo “Đã lưu”.
      </Problem>
    );
  }
  if (state.status === "signed-out") {
    return (
      <Problem>
        Phiên đăng nhập đã hết. Số đã cân vẫn còn trong máy và sẽ tự gửi sau khi{" "}
        <a
          href={`/login?next=${encodeURIComponent("/fish")}`}
          className="font-medium underline underline-offset-4"
        >
          đăng nhập lại
        </a>
        .
      </Problem>
    );
  }
  if (state.status !== "refused" || !state.problem) return null;
  const closed = Boolean(state.lot.closed_at) || /đã chốt/.test(state.problem);
  return (
    <Problem>
      <span className="block">{state.problem}</span>
      <span className="mt-2 flex flex-wrap gap-2">
        {closed ? (
          <Button
            size="sm"
            onClick={() => store?.apply({ lot: { closed_at: null } })}
          >
            Mở lại đợt và gửi
          </Button>
        ) : (
          <Button size="sm" onClick={() => store?.retry()}>
            <RotateCw aria-hidden />
            Gửi lại
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            const sure = await ask({
              title: `Bỏ ${state.unsent} thay đổi chưa gửi?`,
              text: "Chỉ còn trong máy này, bỏ rồi không lấy lại được.",
              yes: "Bỏ phần chưa gửi",
              destructive: true,
            });
            if (sure) store?.discard();
          }}
        >
          Bỏ phần chưa gửi
        </Button>
      </span>
    </Problem>
  );
}

function Problem({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm print:hidden"
    >
      {children}
    </div>
  );
}
