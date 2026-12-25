"use client";

import { X } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { timeText } from "@/lib/fish/analysis";
import { scaleError, tareOf, tareWarning } from "@/lib/fish/checks";
import { formatKg, parseKg, roundKg } from "@/lib/fish/kg";
import type { Checks, Lot, LotPatch } from "@/lib/fish/types";

const NONE: never[] = [];

/**
 * Empty baskets, and a known weight on the trader's scale (FR-W08): the two places where
 * fish is lost without anybody writing down a wrong figure.
 */
export function ChecksCard({
  lot,
  gross,
  locked,
  onLot,
}: {
  lot: Lot;
  /** Kilos on the scale so far, to say what an error costs. */
  gross: number;
  locked: boolean;
  onLot: (patch: LotPatch) => void;
}) {
  const tare = lot.checks.tare ?? NONE;
  const scale = lot.checks.scale ?? NONE;
  const each = tareOf(tare);
  const warning = tareWarning(tare);
  const error = scaleError(scale);
  const change = (patch: Checks) =>
    onLot({ checks: { ...lot.checks, ...patch } });
  if (locked && tare.length + scale.length === 0) return null;

  return (
    <section aria-labelledby="checks-title" className="panel p-4 sm:p-5">
      <h2 id="checks-title" className="font-semibold">
        Kiểm tra rổ và cân
      </h2>

      <Check
        title="Cân rổ không"
        hint="Cân 5–10 rổ ướt cùng lúc. Cân lại giữa buổi để biết lái có đổi rổ nhẹ hơn không."
        labels={["Số rổ", "Tổng kg"]}
        locked={locked}
        onAdd={(baskets, kg) =>
          change({
            tare: [
              ...tare,
              { at: Date.now(), baskets: Math.round(baskets), kg },
            ],
          })
        }
        rows={tare.map((row) => ({
          at: row.at,
          text: `${row.baskets} rổ nặng ${formatKg(row.kg)} kg`,
        }))}
        onRemove={(at) => change({ tare: tare.filter((row) => row.at !== at) })}
      >
        {each > 0 ? (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span>
              Mỗi rổ không nặng <b>{formatKg(each)} kg</b>.
            </span>
            {!locked && each !== lot.tare_kg ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onLot({ tare_kg: Math.min(100, each) })}
              >
                Dùng làm mức trừ bì
              </Button>
            ) : null}
          </p>
        ) : null}
        {warning ? <Warning>{warning}</Warning> : null}
      </Check>

      <Check
        title="Thử cân của lái"
        hint="Đặt vật đã biết đúng số kg (bao cám 25 kg, bình nước 20 kg) lên cân của lái."
        labels={["Nặng thật (kg)", "Cân hiện (kg)"]}
        locked={locked}
        onAdd={(real, shown) =>
          change({ scale: [...scale, { at: Date.now(), real, shown }] })
        }
        rows={scale.map((row) => ({
          at: row.at,
          text: `${formatKg(row.real)} kg, cân hiện ${formatKg(row.shown)} kg`,
        }))}
        onRemove={(at) =>
          change({ scale: scale.filter((row) => row.at !== at) })
        }
      >
        {error === null ? null : Math.abs(error) < 0.003 ? (
          <p className="text-sm">Cân đúng.</p>
        ) : (
          <Warning>
            Cân báo {error < 0 ? "thiếu" : "dư"}{" "}
            {formatKg(roundKg(Math.abs(error) * 100))}%
            {gross > 0
              ? `, cả đợt khoảng ${formatKg(Math.round(Math.abs(gross / (1 + error) - gross)))} kg`
              : ""}
            .
          </Warning>
        )}
      </Check>
    </section>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm"
    >
      {children}
    </p>
  );
}

function Check({
  title,
  hint,
  labels,
  locked,
  rows,
  onAdd,
  onRemove,
  children,
}: {
  title: string;
  hint: string;
  labels: [string, string];
  locked: boolean;
  rows: { at: number; text: string }[];
  onAdd: (first: number, second: number) => void;
  onRemove: (at: number) => void;
  children: React.ReactNode;
}) {
  const [texts, setTexts] = useState(["", ""]);
  const values = texts.map((text) => parseKg(text));
  const id = `check-${labels[0].length}-${labels[1].length}`;

  function submit(event: FormEvent) {
    event.preventDefault();
    const [first, second] = values;
    if (first === null || second === null) return;
    onAdd(first, second);
    setTexts(["", ""]);
  }

  return (
    <div className="mt-4 space-y-2 border-t pt-4">
      <h3 className="text-sm font-medium">{title}</h3>
      {locked ? null : (
        <>
          <p className="text-xs text-pretty text-muted-foreground">{hint}</p>
          <form onSubmit={submit} className="flex items-end gap-2">
            {labels.map((label, index) => (
              <div key={label} className="min-w-0 flex-1 space-y-1.5">
                <Label htmlFor={`${id}-${index}`} className="text-xs">
                  {label}
                </Label>
                <Input
                  id={`${id}-${index}`}
                  inputMode="decimal"
                  autoComplete="off"
                  value={texts[index]}
                  onChange={(event) => {
                    const next = [...texts];
                    next[index] = event.target.value;
                    setTexts(next);
                  }}
                />
              </div>
            ))}
            <Button
              type="submit"
              variant="outline"
              disabled={values.includes(null)}
            >
              Ghi
            </Button>
          </form>
        </>
      )}
      {rows.length > 0 ? (
        <ul className="text-sm tabular-nums">
          {rows.map((row) => (
            <li key={row.at} className="flex items-center gap-2">
              <span className="text-muted-foreground">{timeText(row.at)}</span>
              <span className="min-w-0 flex-1">{row.text}</span>
              {locked ? null : (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Bỏ: ${row.text}`}
                  onClick={() => onRemove(row.at)}
                >
                  <X aria-hidden />
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {children}
    </div>
  );
}
