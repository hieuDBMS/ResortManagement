"use client";

import { useEffect, useState } from "react";

import { RecordSheet } from "@/components/finance/record-sheet";
import type { DocumentDefaults } from "@/components/inventory/document-editor";
import { DocumentIcon, StockMeter } from "@/components/inventory/parts";
import { Loading, Skeleton } from "@/components/manager/skeletons";
import { StatTile } from "@/components/manager/stat-tile";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatUnitPrice, formatVND } from "@/lib/format";
import { blankLine, type DocumentDraft } from "@/lib/inventory/document-draft";
import {
  expiryState,
  expiryText,
  formatDifference,
  formatStock,
  inLargestUnit,
  round3,
  stockStatus,
  type StockRow,
} from "@/lib/inventory/stock";
import {
  DOCUMENT_LABELS,
  reasonLabel,
  type CatalogEntry,
  type HistoryEntry,
} from "@/lib/inventory/types";
import { cn } from "@/lib/utils";

const LIMIT_MS = 15_000;

/** The stock card of an item: where it lies, its lots and what moved. */
export function ItemDetail({
  row,
  warehouses,
  today,
  canEdit,
  onClose,
  onEdit,
  onDocument,
}: {
  /** For all warehouses. */
  row: StockRow;
  warehouses: CatalogEntry[];
  today: string;
  canEdit: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDocument: (defaults: DocumentDefaults) => void;
}) {
  const { item } = row;
  const nameOf = new Map(warehouses.map((w) => [w.id, w.name]));
  const places = row.balances.filter((b) => b.quantity > 0);
  const larger = inLargestUnit(row.total, item);
  const start = (type: "receipt" | "issue"): DocumentDefaults => {
    const lines: DocumentDraft["lines"] = [blankLine(0, item)];
    // Issue from where most of it lies.
    const most = [...places].sort((a, b) => b.quantity - a.quantity)[0];
    return {
      type,
      lines,
      ...(type === "issue" && most ? { warehouse_id: most.warehouse_id } : {}),
    };
  };

  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={item.name}
      description={`${item.sku} · ${item.category}`}
    >
      <div className="space-y-5 px-4 pb-6">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-3xl font-semibold tracking-tight tabular-nums">
                {formatStock(row.total, item.base_unit)}
              </p>
              {larger ? (
                <p className="text-sm text-muted-foreground">= {larger}</p>
              ) : null}
            </div>
            <StatusBadge {...stockStatus(row)} />
          </div>
          <StockMeter row={row} />
          {item.min_stock > 0 ? (
            <p className="text-xs text-muted-foreground">
              Tối thiểu {formatStock(item.min_stock, item.base_unit)}
              {row.short
                ? `, cần mua thêm ít nhất ${formatStock(round3(item.min_stock - row.total), item.base_unit)}`
                : ""}
            </p>
          ) : null}
        </div>

        {canEdit ? (
          <div className="grid grid-cols-3 gap-2">
            <Button
              disabled={!item.is_active}
              onClick={() => onDocument(start("receipt"))}
            >
              Nhập
            </Button>
            <Button
              variant="outline"
              disabled={row.total <= 0}
              onClick={() => onDocument(start("issue"))}
            >
              Xuất
            </Button>
            <Button variant="outline" onClick={onEdit}>
              Sửa
            </Button>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <StatTile label="Giá trị tồn" value={formatVND(row.value)} />
          <StatTile
            label={`Giá bình quân / ${item.base_unit}`}
            value={
              row.averageCost === null ? "—" : formatUnitPrice(row.averageCost)
            }
          />
        </div>

        {places.length > 0 ? (
          <Section title="Theo kho">
            <ul className="divide-y rounded-xl border text-sm">
              {places.map((place) => (
                <li
                  key={place.warehouse_id}
                  className="flex justify-between gap-3 px-3 py-2.5"
                >
                  <span>{nameOf.get(place.warehouse_id) ?? "—"}</span>
                  <span className="font-medium tabular-nums">
                    {formatStock(place.quantity, item.base_unit)}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {row.lots.length > 0 ? (
          <Section title="Lô và hạn sử dụng">
            <ul className="divide-y rounded-xl border text-sm">
              {row.lots.map((lot) => {
                const state = expiryState(lot.expiry_date, today);
                return (
                  <li
                    key={`${lot.warehouse_id}|${lot.lot_no}|${lot.expiry_date}`}
                    className="flex items-start justify-between gap-3 px-3 py-2.5"
                  >
                    <span className="min-w-0">
                      <span className="block tabular-nums">
                        {lot.expiry_date
                          ? formatDate(lot.expiry_date)
                          : "Không ghi hạn"}
                        {lot.lot_no ? ` · lô ${lot.lot_no}` : ""}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {nameOf.get(lot.warehouse_id)}
                        {lot.expiry_date ? (
                          <>
                            {" · "}
                            <span
                              className={cn(
                                state === "expired" &&
                                  "font-medium text-destructive",
                                state === "soon" &&
                                  "font-medium text-foreground",
                              )}
                            >
                              {expiryText(lot.expiry_date, today)}
                            </span>
                          </>
                        ) : null}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {formatStock(lot.quantity, item.base_unit)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Section>
        ) : null}

        <Section title="Thẻ kho">
          <History itemId={item.id} unit={item.base_unit} total={row.total} />
        </Section>
      </div>
    </RecordSheet>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

async function fetchHistory(itemId: string): Promise<HistoryEntry[]> {
  const response = await fetch(`/inventory/stock/history?item=${itemId}`, {
    signal: AbortSignal.timeout(LIMIT_MS),
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json();
}

/** The last movements, read when the card opens. */
function History({
  itemId,
  unit,
  total,
}: {
  itemId: string;
  unit: string;
  total: number;
}) {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState<string>();

  const [attempt, setAttempt] = useState(0);

  // Again when the stock changes, e.g. after a document from this card.
  useEffect(() => {
    let current = true;
    fetchHistory(itemId).then(
      (rows) => {
        if (!current) return;
        setEntries(rows);
        setError(undefined);
      },
      () => {
        if (!current) return;
        setError("Chưa đọc được thẻ kho. Kiểm tra mạng rồi thử lại.");
      },
    );
    return () => {
      current = false;
    };
  }, [itemId, total, attempt]);

  if (error) {
    return (
      <div role="alert" className="space-y-2 text-sm">
        <p className="text-muted-foreground">{error}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setAttempt((n) => n + 1)}
        >
          Thử lại
        </Button>
      </div>
    );
  }
  if (!entries) {
    return (
      <Loading className="space-y-2">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </Loading>
    );
  }
  if (entries.length === 0) {
    return (
      <p className="rounded-xl border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
        Chưa có nhập xuất nào.
      </p>
    );
  }

  // Newest first: what is left after each one follows from the stock now.
  const left = entries.map((_, index) =>
    round3(
      total - entries.slice(0, index).reduce((sum, e) => sum + e.quantity, 0),
    ),
  );
  return (
    <ol className="divide-y rounded-xl border text-sm">
      {entries.map((entry, index) => (
        <li key={entry.id} className="flex items-center gap-3 px-3 py-2.5">
          <DocumentIcon type={entry.type} className="size-8" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">
              {[
                reasonLabel(entry.type, entry.reason) ||
                  DOCUMENT_LABELS[entry.type].short,
                entry.party,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <span className="block truncate text-xs text-muted-foreground tabular-nums">
              {formatDate(entry.date)} · {entry.warehouse} · {entry.number}
            </span>
          </span>
          <span className="shrink-0 text-right tabular-nums">
            <span className="block font-medium">
              {formatDifference(entry.quantity, unit)}
            </span>
            <span className="block text-xs text-muted-foreground">
              còn {formatStock(left[index])}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
