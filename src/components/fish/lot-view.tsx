"use client";

import {
  ArrowLeft,
  Lock,
  LockOpen,
  Printer,
  Scale,
  Send,
  Undo2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { BasketDialog } from "@/components/fish/basket-dialog";
import { BoxesCard } from "@/components/fish/boxes-card";
import { ChecksCard } from "@/components/fish/checks-card";
import { IncomeCard } from "@/components/fish/income-card";
import { LotForm } from "@/components/fish/lot-form";
import { MoneyCard } from "@/components/fish/money-card";
import { NightCard } from "@/components/fish/night-card";
import { PrintSlip } from "@/components/fish/print-slip";
import { SplitDialog } from "@/components/fish/split-dialog";
import { SyncBadge, SyncProblem } from "@/components/fish/sync-badge";
import { NativeSelect } from "@/components/finance/fields";
import { RowActions } from "@/components/finance/record-sheet";
import { RESORT_NAME } from "@/components/manager/brand";
import { NavLink } from "@/components/manager/nav-link";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { BoxView } from "@/lib/fish/boxes";
import { formatKg } from "@/lib/fish/kg";
import { moneyOf } from "@/lib/fish/money";
import { failureText, mergeLots, splitLot } from "@/lib/fish/send";
import { shareText } from "@/lib/fish/share";
import { lotStatus } from "@/lib/fish/status";
import { openLot, useLot } from "@/lib/fish/store";
import type { Basket, Changes, SyncAnswer } from "@/lib/fish/types";
import type { FinanceCatalogs } from "@/lib/finance/types";
import { formatDate } from "@/lib/format";
import { newRequestId } from "@/lib/request-id";

export type OtherLot = { id: string; label: string };

type Note = { text: string; back?: Changes };
type Open =
  | { what: "info" }
  | { what: "merge" }
  | { what: "split"; scope: string }
  | { what: "basket"; basket: Basket };

/** One lot (FR-W04 to FR-W11): its boxes, its money, and the trader's figures beside ours. */
export function LotView({
  id,
  initial,
  others,
  buyers,
  catalogs,
}: {
  id: string;
  initial: SyncAnswer;
  /** Open lots that this one can be joined to. */
  others: OtherLot[];
  buyers: string[];
  catalogs: FinanceCatalogs;
}) {
  const router = useRouter();
  const { state, store } = useLot(id, initial);
  const [note, setNote] = useState<Note | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState(false);
  const { lot, views, baskets, canWrite } = state;
  const close = () => setOpen(null);

  if (state.missing) return <MissingLot />;

  const money = moneyOf(
    lot,
    views.map((box) => ({
      grade: box.grade,
      price: box.price,
      count: box.baskets.length,
      kg: box.kg,
    })),
  );
  const locked = !canWrite || Boolean(lot.closed_at || lot.deleted_at);

  function change(changes: Changes, text?: string) {
    const back = store?.apply(changes);
    setNote(text ? { text, back } : null);
  }

  /** Two lots change together: both have to be on the server first. */
  async function onServer(call: () => ReturnType<typeof mergeLots>) {
    if (busy) return false;
    if (store && store.getState().unsent > 0) {
      void store.sync();
      setNote({ text: "Còn số chưa gửi. Đợi báo “Đã lưu” rồi làm lại." });
      return false;
    }
    setBusy(true);
    const result = await call();
    setBusy(false);
    if ("failure" in result) {
      setNote({ text: failureText(result) });
      return false;
    }
    void store?.sync();
    return true;
  }

  async function newLotFrom(box: BoxView) {
    const newId = newRequestId();
    const ids = views.filter((b) => b.number >= box.number).map((b) => b.id);
    if (await onServer(() => splitLot(id, ids, newId))) {
      router.push(`/fish/${newId}`);
    }
  }

  async function mergeInto(other: string) {
    if (!(await onServer(() => mergeLots(id, other)))) return;
    close();
    void openLot(other).sync();
    router.push(`/fish/${other}`);
  }

  async function share() {
    const text = shareText(RESORT_NAME, lot, views, money);
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setNote({ text: "Đã chép phiếu cân. Dán vào Zalo để gửi." });
      }
    } catch (error) {
      // Closing the phone's own menu is no failure.
      if ((error as Error).name !== "AbortError") {
        setNote({
          text: "Máy này không cho gửi hoặc chép. Hãy dùng In phiếu.",
        });
      }
    }
  }

  const facts = [
    formatDate(lot.lot_date),
    lot.vehicle && `Xe ${lot.vehicle}`,
    lot.pond && `Ao ${lot.pond}`,
    lot.buyer_phone,
  ].filter(Boolean);

  return (
    <>
      <div className="space-y-4 print:hidden">
        <NavLink
          href="/fish"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground pointer-coarse:min-h-11"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Sổ cân cá
        </NavLink>

        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 space-y-1">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-balance">
              {lot.buyer_name ?? "Đợt cân cá"}
            </h1>
            <p className="text-sm text-muted-foreground">{facts.join(" · ")}</p>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <StatusBadge {...lotStatus(lot)} />
              <SyncBadge state={state} />
              {lot.number ? (
                <span className="font-mono text-xs text-muted-foreground">
                  {lot.number}
                </span>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
            {locked ? null : (
              <Button asChild className="max-sm:h-12 max-sm:w-full">
                <NavLink href={`/fish/weigh?lot=${id}`}>
                  <Scale aria-hidden />
                  Cân tiếp
                </NavLink>
              </Button>
            )}
            <Button
              variant="outline"
              className="max-sm:flex-1"
              disabled={views.length === 0}
              onClick={() => void share()}
            >
              <Send aria-hidden />
              Gửi Zalo
            </Button>
            <Button
              variant="outline"
              className="max-sm:flex-1"
              disabled={views.length === 0}
              onClick={() => window.print()}
            >
              <Printer aria-hidden />
              In phiếu
            </Button>
            {canWrite ? (
              <RowActions
                label="đợt cân"
                actions={
                  lot.deleted_at
                    ? []
                    : [
                        {
                          label: "Sửa thông tin",
                          onSelect: () => setOpen({ what: "info" }),
                        },
                        ...(others.length > 0 && !lot.closed_at && !lot.income
                          ? [
                              {
                                label: "Gộp vào đợt khác",
                                onSelect: () => setOpen({ what: "merge" }),
                              },
                            ]
                          : []),
                        {
                          label: "Xóa đợt này",
                          destructive: true,
                          onSelect: () =>
                            change(
                              { lot: { deleted_at: new Date().toISOString() } },
                              lot.income
                                ? "Đã xóa đợt cân. Khoản thu của đợt vẫn còn trong sổ thu chi."
                                : "Đã xóa đợt cân. Tìm lại ở nút “Đã xóa” của sổ.",
                            ),
                        },
                      ]
                }
              />
            ) : null}
          </div>
        </header>

        <SyncProblem state={state} store={store} />
        <p
          role="status"
          className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-accent px-3 py-1 text-sm text-accent-foreground empty:sr-only"
        >
          {note ? (
            <>
              <span>{note.text}</span>
              {note.back ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => {
                    if (note.back) store?.apply(note.back);
                    setNote({ text: "Đã hoàn tác." });
                  }}
                >
                  <Undo2 aria-hidden />
                  Hoàn tác
                </Button>
              ) : null}
            </>
          ) : null}
        </p>

        <dl className="grid grid-cols-3 divide-x panel text-center">
          {[
            ["Số hộp", String(views.length)],
            ["Số rổ", String(money.count)],
            ["Tổng kg", formatKg(money.gross)],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 px-2 py-3">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="truncate text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
                {value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="space-y-4 lg:order-last">
            <MoneyCard
              lot={lot}
              money={money}
              locked={locked}
              onLot={(patch) => change({ lot: patch })}
            />
            <IncomeCard
              state={state}
              store={store}
              money={money}
              catalogs={catalogs}
              onDone={(text) => setNote({ text })}
            />
            {canWrite && !lot.deleted_at ? (
              <Button
                variant="outline"
                className="w-full"
                disabled={views.length === 0}
                onClick={() =>
                  lot.closed_at
                    ? change({ lot: { closed_at: null } }, "Đã mở lại đợt cân.")
                    : change(
                        { lot: { closed_at: new Date().toISOString() } },
                        "Đã chốt: số kg và giá được khóa lại.",
                      )
                }
              >
                {lot.closed_at ? (
                  <LockOpen aria-hidden />
                ) : (
                  <Lock aria-hidden />
                )}
                {lot.closed_at ? "Mở lại để sửa" : "Chốt đợt với lái"}
              </Button>
            ) : null}
          </div>
          <div className="min-w-0 space-y-4">
            <BoxesCard
              state={state}
              locked={locked}
              onChange={change}
              onPick={(basket) => setOpen({ what: "basket", basket })}
              onSplit={(scope) => setOpen({ what: "split", scope })}
              onNewLot={(box) => void newLotFrom(box)}
            />
            <div className="grid items-start gap-4 md:grid-cols-2">
              <ChecksCard
                lot={lot}
                gross={money.gross}
                locked={locked}
                onLot={(patch) => change({ lot: patch })}
              />
              <NightCard baskets={baskets} />
            </div>
          </div>
        </div>
      </div>
      <PrintSlip resort={RESORT_NAME} lot={lot} views={views} money={money} />

      {open?.what === "info" ? (
        <LotForm
          lot={lot}
          buyers={buyers}
          onSave={(patch) => {
            change({ lot: patch }, "Đã lưu thông tin đợt cân.");
            close();
          }}
          onClose={close}
        />
      ) : null}
      {open?.what === "basket" ? (
        <BasketDialog
          basket={open.basket}
          views={views}
          onChange={change}
          onClose={close}
        />
      ) : null}
      {open?.what === "split" ? (
        <SplitDialog
          lot={lot}
          views={views}
          scope={open.scope}
          onChange={change}
          onClose={close}
        />
      ) : null}
      {open?.what === "merge" ? (
        <MergeDialog
          others={others}
          busy={busy}
          onMerge={(other) => void mergeInto(other)}
          onClose={close}
        />
      ) : null}
    </>
  );
}

function MergeDialog({
  others,
  busy,
  onMerge,
  onClose,
}: {
  others: OtherLot[];
  busy: boolean;
  onMerge: (id: string) => void;
  onClose: () => void;
}) {
  const [other, setOther] = useState(others[0].id);
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Gộp vào đợt khác</DialogTitle>
          <DialogDescription>
            Các hộp của đợt này xếp sau các hộp của đợt kia và đánh số tiếp. Đợt
            này sẽ nằm trong mục “Đã xóa”.
          </DialogDescription>
        </DialogHeader>
        <NativeSelect
          aria-label="Đợt nhận các hộp"
          value={other}
          onChange={(event) => setOther(event.target.value)}
          options={others.map(({ id, label }) => ({ value: id, label }))}
        />
        <Button size="lg" disabled={busy} onClick={() => onMerge(other)}>
          {busy ? "Đang gộp..." : "Gộp"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function MissingLot() {
  return (
    <div className="space-y-4 panel p-6">
      <h1 className="text-lg font-semibold">Không có đợt cân này</h1>
      <p className="text-sm text-muted-foreground">Link chưa đúng.</p>
      <Button asChild variant="outline">
        <NavLink href="/fish">Mở sổ cân cá</NavLink>
      </Button>
    </div>
  );
}
