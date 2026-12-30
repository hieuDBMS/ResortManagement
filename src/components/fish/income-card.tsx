"use client";

import { Link2, Plus } from "lucide-react";
import { useEffect, useState } from "react";

import { EditorPart } from "@/components/finance/editor-part";
import type { IncomeCatalogs } from "@/components/finance/income-editor";
import type { IncomeDefaults } from "@/components/finance/income-form";
import { NavLink } from "@/components/manager/nav-link";
import { usePart } from "@/components/manager/use-part";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatKg } from "@/lib/fish/kg";
import { incomeItems, likelyIncome, type Money } from "@/lib/fish/money";
import {
  failureText,
  readFishIncomes,
  type FoundIncome,
} from "@/lib/fish/send";
import type { LotState, LotStore } from "@/lib/fish/store";
import { BOOKS } from "@/lib/finance/books";
import { cashDefaults } from "@/lib/finance/forms";
import { fishSource } from "@/lib/finance/sources";
import type { FinanceCatalogs } from "@/lib/finance/types";
import { formatDate, formatVND } from "@/lib/format";

const loadIncomeEditor = () =>
  import("@/components/finance/income-editor").then((m) => m.IncomeEditor);

/**
 * The money of a lot among the incomes of the fish (FR-W11, FR-F29): written down once, and compared. An income
 * that somebody wrote down by hand already is offered first, so that it is not counted twice.
 */
export function IncomeCard({
  state,
  store,
  money,
  catalogs,
  onDone,
}: {
  state: LotState;
  store: LotStore | null;
  money: Money;
  catalogs: FinanceCatalogs;
  onDone: (message: string) => void;
}) {
  const { lot, canWrite } = state;
  const editor = usePart(loadIncomeEditor, canWrite && !lot.income);
  const [defaults, setDefaults] = useState<IncomeDefaults | null>(null);
  const [found, setFound] = useState<FoundIncome[] | string | null>(null);
  /** Fish incomes around the day of the lot; undefined until the server has answered. */
  const [near, setNear] = useState<FoundIncome[]>();
  const [another, setAnother] = useState(false);
  const incomes: IncomeCatalogs = { ...catalogs, known: [] };
  const open = canWrite && !lot.income && money.count > 0;
  const likely = another ? undefined : likelyIncome(near ?? [], money.total);

  useEffect(() => {
    if (!open) return;
    let stopped = false;
    void readFishIncomes(lot.lot_date).then((result) => {
      if (!stopped) setNear("incomes" in result ? result.incomes : []);
    });
    return () => {
      stopped = true;
    };
  }, [open, lot.lot_date]);

  function write() {
    editor.load();
    setDefaults({
      ...cashDefaults(catalogs),
      // The income gets the id of the lot, which ties the two in the database.
      request_id: lot.id,
      income_date: lot.lot_date,
      category_id: fishSource(catalogs.incomeCategories)?.id,
      items: incomeItems(money),
      description: [
        `Bán cá${lot.buyer_name ? ` cho ${lot.buyer_name}` : ""}`,
        lot.number,
        `${money.count} rổ, ${formatKg(money.gross)} kg`,
      ]
        .filter(Boolean)
        .join(", "),
    });
  }

  async function search() {
    setFound([]);
    const result = await readFishIncomes(lot.lot_date);
    setFound("incomes" in result ? result.incomes : failureText(result));
  }

  function tie({ id, number }: FoundIncome) {
    store?.apply({ lot: { income_id: id } });
    setFound(null);
    onDone(`Đã gắn khoản thu ${number}.`);
  }

  if (lot.income) {
    const { income } = lot;
    const gap = money.total === null ? 0 : income.amount - money.total;
    return (
      <section
        aria-label="Khoản thu"
        className="space-y-2 panel p-4 text-sm sm:p-5"
      >
        <p>
          Đã ghi thu{" "}
          <NavLink
            href={`${BOOKS.fish.incomes.href}?month=${income.income_date.slice(0, 7)}`}
            className="font-medium underline underline-offset-4"
          >
            {income.number}
          </NavLink>
          , ngày {formatDate(income.income_date)}:{" "}
          <b className="tabular-nums">{formatVND(income.amount)}</b>.
        </p>
        {gap !== 0 ? (
          <p
            role="alert"
            className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2"
          >
            Khoản thu {gap > 0 ? "nhiều" : "ít"} hơn tiền cá của đợt này{" "}
            {formatVND(Math.abs(gap))}. Hãy sửa khoản thu hoặc giá của đợt.
          </p>
        ) : null}
        {/* Its own income is tied for good; one that was picked can be let go. */}
        {canWrite && income.id !== lot.id ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              store?.apply({ lot: { income_id: null } });
              onDone(`Đã gỡ khoản thu ${income.number} khỏi đợt này.`);
            }}
          >
            Gỡ khỏi đợt này
          </Button>
        ) : null}
      </section>
    );
  }
  if (!open) return null;

  return (
    <section
      aria-label="Khoản thu"
      className="space-y-3 panel p-4 text-sm sm:p-5"
    >
      {/* Two lines from the start: the answer of the server moves nothing. */}
      {likely ? (
        <>
          <p className="min-h-10">
            Khoản thu <b>{likely.number}</b> ngày{" "}
            {formatDate(likely.income_date)},{" "}
            <b className="tabular-nums">{formatVND(likely.amount)}</b>, có vẻ là
            tiền của đợt này.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => tie(likely)}>
              <Link2 aria-hidden />
              Đúng, gắn vào đợt
            </Button>
            <Button variant="outline" onClick={() => setAnother(true)}>
              Không phải
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="min-h-10 text-muted-foreground">
            {money.total === null
              ? "Điền giá xong là ghi được khoản thu."
              : "Tiền của đợt này chưa vào sổ thu chi cá."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={money.total === null || near === undefined}
              onPointerEnter={editor.load}
              onClick={write}
            >
              <Plus aria-hidden />
              Ghi khoản thu
            </Button>
            <Button variant="outline" onClick={() => void search()}>
              <Link2 aria-hidden />
              Đã ghi rồi
            </Button>
          </div>
        </>
      )}
      {defaults ? (
        <EditorPart
          editor={editor}
          wide
          catalogs={incomes}
          defaults={defaults}
          onClose={() => setDefaults(null)}
          onDone={(message) => {
            setDefaults(null);
            void store?.sync();
            onDone(message ?? "Đã ghi khoản thu.");
          }}
        />
      ) : null}
      {found !== null ? (
        <Dialog open onOpenChange={(open) => !open && setFound(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Chọn khoản thu của đợt này</DialogTitle>
              <DialogDescription>
                Các khoản bán cá ghi gần ngày cân, để không ghi hai lần.
              </DialogDescription>
            </DialogHeader>
            {typeof found === "string" ? (
              <p role="alert" className="text-sm text-destructive">
                {found}
              </p>
            ) : found.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Không thấy khoản thu bán cá nào gần ngày này.
              </p>
            ) : (
              <ul className="space-y-2">
                {found.map((income) => (
                  <li key={income.id}>
                    <button
                      type="button"
                      onClick={() => tie(income)}
                      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border bg-card px-4 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="min-w-0">
                        <span className="block font-medium">
                          {formatDate(income.income_date)} · {income.number}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {income.taken ? "Đã gắn với một đợt · " : ""}
                          {income.description}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {formatVND(income.amount)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </DialogContent>
        </Dialog>
      ) : null}
    </section>
  );
}
