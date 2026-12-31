"use client";

import { Plus, Scale } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { LotForm } from "@/components/fish/lot-form";
import { LIST_ABOVE_BUTTON } from "@/components/finance/delete-records";
import { Notice } from "@/components/finance/record-sheet";
import { FLOATING_BUTTON } from "@/components/inventory/parts";
import { DataTable } from "@/components/manager/data-table";
import { NavLink, NavPending } from "@/components/manager/nav-link";
import { StatusBadge } from "@/components/manager/status-badge";
import { useNewParam } from "@/components/manager/use-new-param";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { Button } from "@/components/ui/button";
import { LAST_LOT_KEY, unsentLots } from "@/lib/fish/keep";
import { formatKg, sumKg } from "@/lib/fish/kg";
import { readBook } from "@/lib/fish/send";
import { keepShell } from "@/lib/fish/shell";
import { lotStatus, startOf, summaryMoney } from "@/lib/fish/status";
import { openLot, type LotState } from "@/lib/fish/store";
import {
  emptyLot,
  type Lot,
  type LotPatch,
  type LotSummary,
} from "@/lib/fish/types";
import { formatDate, formatVND } from "@/lib/format";
import { newRequestId } from "@/lib/request-id";
import { writeStored } from "@/lib/stored";
import { cn } from "@/lib/utils";

const noLoad = () => {};

/** A lot of this phone in the shape of the list. */
const summaryOf = ({ lot, views }: LotState): LotSummary => ({
  ...lot,
  boxes: views.map(({ baskets, number: _number, ...box }) => {
    void _number;
    return {
      ...box,
      baskets: baskets.length,
      first_at: new Date(baskets[0].weighed_at).toISOString(),
      last_at: new Date(baskets.at(-1)!.weighed_at).toISOString(),
    };
  }),
});

/** What this phone knows better than the server: rows that wait for a network. */
function withUnsent(lots: LotSummary[]): LotSummary[] {
  const mine = unsentLots()
    .map((id) => openLot(id).getState())
    .filter((state) => state.loaded)
    .map(summaryOf);
  if (mine.length === 0) return lots;
  const ids = new Set(mine.map((lot) => lot.id));
  return [...mine, ...lots.filter((lot) => !ids.has(lot.id))].sort((a, b) =>
    b.lot_date.localeCompare(a.lot_date),
  );
}

const countOf = (lot: LotSummary) =>
  lot.boxes.reduce((sum, box) => sum + box.baskets, 0);
const kgOf = (lot: LotSummary) => sumKg(lot.boxes.map((box) => box.kg));

/** Every sale of fish to a trader (FR-W01): the one that goes on now comes first. */
export function LotsView({
  initial,
  today,
  canWrite,
}: {
  initial: LotSummary[];
  today: string;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [lots, setLots] = useState(initial);
  const [creating, setCreating] = useState<Lot | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const [notice, setNotice] = useState<string>();

  const deleted = lots.filter((lot) => lot.deleted_at);
  const kept = lots.filter((lot) => !lot.deleted_at);
  const shown = showDeleted ? deleted : kept;
  const { visible, more } = useRowLimit(shown);
  const open = kept.filter((lot) => !lot.closed_at && !lot.income);
  const [current] = open;

  // The baskets of another phone, and those of this one that are still on their way.
  useEffect(() => {
    let stopped = false;
    async function read() {
      if (document.hidden) return;
      const result = await readBook();
      if (stopped) return;
      setLots((before) => withUnsent("lots" in result ? result.lots : before));
    }
    void read();
    const timer = setInterval(() => void read(), 30_000);
    document.addEventListener("visibilitychange", read);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, []);
  useEffect(() => keepShell(), []);

  const start = () =>
    setCreating({ ...emptyLot(newRequestId(), today), ...startOf(kept[0]) });
  useNewParam(() => canWrite && start(), noLoad);

  function create(lot: Lot, patch: LotPatch) {
    const { lot_date, pricing, box_rule, box_size, tare_kg, shrink_pct } = lot;
    openLot(lot.id).apply({
      lot: {
        lot_date,
        pricing,
        box_rule,
        box_size,
        tare_kg,
        shrink_pct,
        ...patch,
      },
    });
    writeStored(LAST_LOT_KEY, lot.id);
    // Or it would be open again on the way back to the book.
    setCreating(null);
    router.push(`/fish/weigh?lot=${lot.id}`);
  }

  function restore(lot: LotSummary) {
    openLot(lot.id).apply({ lot: { deleted_at: null } });
    setLots((before) =>
      before.map((row) =>
        row.id === lot.id ? { ...row, deleted_at: null } : row,
      ),
    );
    setShowDeleted(false);
    setNotice(`Đã lấy lại đợt ${lot.number}.`);
  }

  const total = kept.reduce(
    (sum, lot) => sum + (summaryMoney(lot).total ?? 0),
    0,
  );

  return (
    <div className={cn("space-y-4", canWrite && LIST_ABOVE_BUTTON)}>
      {current ? <Current lot={current} canWrite={canWrite} /> : null}
      <div
        className={cn(
          "flex flex-wrap items-center justify-end gap-2",
          // Only the round button is in it, and that one floats.
          deleted.length === 0 && "max-md:contents",
        )}
      >
        {deleted.length > 0 ? (
          <Button
            variant="outline"
            aria-pressed={showDeleted}
            onClick={() => setShowDeleted(!showDeleted)}
          >
            {showDeleted ? "Xem sổ" : `Đã xóa (${deleted.length})`}
          </Button>
        ) : null}
        {canWrite ? (
          <Button className={FLOATING_BUTTON} onClick={start}>
            <Plus aria-hidden />
            Đợt cân mới
          </Button>
        ) : null}
      </div>
      <Notice message={notice} />

      <DataTable<LotSummary>
        rows={visible}
        rowKey={(lot) => lot.id}
        empty={
          showDeleted
            ? "Chưa xóa đợt nào."
            : canWrite
              ? "Chưa có đợt cân nào. Bấm “Đợt cân mới” khi thương lái tới."
              : "Chưa có đợt cân nào."
        }
        footer={
          showDeleted ? null : (
            <div className="flex flex-wrap justify-between gap-x-6 gap-y-1">
              <span className="text-muted-foreground">
                {kept.length} đợt, {formatKg(sumKg(kept.map(kgOf)))} kg
              </span>
              <span className="font-medium tabular-nums">
                {formatVND(total)}
              </span>
            </div>
          )
        }
        columns={[
          {
            key: "buyer",
            header: "Đợt cân",
            phone: "title",
            cell: (lot) => (
              <NavLink
                href={`/fish/${lot.id}`}
                className="group -my-2 flex flex-col justify-center rounded-md py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:min-h-11"
              >
                <span className="line-clamp-2 font-medium whitespace-normal group-hover:underline">
                  {lot.buyer_name ?? "Chưa ghi thương lái"}
                </span>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                  {formatDate(lot.lot_date)}
                  {lot.number ? (
                    <span className="font-mono">{lot.number}</span>
                  ) : null}
                  <NavPending />
                </span>
              </NavLink>
            ),
          },
          {
            key: "boxes",
            header: "Số hộp",
            align: "right",
            phone: "meta",
            cell: (lot) => (
              <span>
                {lot.boxes.length}
                <span className="hidden stacked:inline"> hộp</span>
              </span>
            ),
          },
          {
            key: "baskets",
            header: "Số rổ",
            align: "right",
            phone: "meta",
            cell: (lot) => (
              <span>
                {countOf(lot)}
                <span className="hidden stacked:inline"> rổ</span>
              </span>
            ),
          },
          {
            key: "kg",
            header: "Số kg",
            align: "right",
            phone: "value",
            cell: (lot) => (
              <span className="font-medium">{formatKg(kgOf(lot))} kg</span>
            ),
          },
          {
            key: "money",
            header: "Tiền cá",
            align: "right",
            phone: "meta",
            cell: (lot) => {
              const { total: amount } = summaryMoney(lot);
              return amount === null ? "Chưa có giá" : formatVND(amount);
            },
          },
          {
            key: "status",
            header: "Trạng thái",
            phone: "meta",
            cell: (lot) =>
              showDeleted && canWrite ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => restore(lot)}
                >
                  Lấy lại
                </Button>
              ) : (
                <StatusBadge {...lotStatus(lot)} />
              ),
          },
        ]}
      />
      {more}
      {creating ? (
        <LotForm
          isNew
          lot={creating}
          buyers={[
            ...new Set(lots.flatMap((lot) => lot.buyer_name ?? [])),
          ].slice(0, 30)}
          onSave={(patch) => create(creating, patch)}
          onClose={() => setCreating(null)}
        />
      ) : null}
    </div>
  );
}

/** The lot at the pond now, with the way back to the keypad. */
function Current({ lot, canWrite }: { lot: LotSummary; canWrite: boolean }) {
  const { total } = summaryMoney(lot);
  return (
    <section
      data-surface="feature"
      aria-label="Đợt đang cân"
      className="flex flex-wrap items-end justify-between gap-4 panel p-4 sm:p-5"
    >
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">
          Đang cân · {formatDate(lot.lot_date)}
        </p>
        <h2 className="mt-0.5 truncate text-lg font-semibold">
          {lot.buyer_name ?? "Chưa ghi thương lái"}
        </h2>
        <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
          {formatKg(kgOf(lot))} kg
        </p>
        <p className="mt-1 text-sm text-muted-foreground tabular-nums">
          {lot.boxes.length} hộp · {countOf(lot)} rổ
          {total === null ? "" : ` · ${formatVND(total)}`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2 max-sm:w-full">
        <Button
          asChild
          size="lg"
          variant="outline"
          className="border-border bg-transparent text-foreground hover:bg-muted hover:text-foreground max-sm:flex-1"
        >
          <NavLink href={`/fish/${lot.id}`}>Xem đợt này</NavLink>
        </Button>
        {canWrite ? (
          <Button
            asChild
            size="lg"
            className="bg-feature-foreground text-feature hover:bg-feature-foreground/90 max-sm:flex-1"
          >
            <NavLink href={`/fish/weigh?lot=${lot.id}`}>
              <Scale aria-hidden />
              Cân tiếp
            </NavLink>
          </Button>
        ) : null}
      </div>
    </section>
  );
}
