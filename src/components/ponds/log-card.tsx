"use client";

import { useState } from "react";

import { RowActions } from "@/components/finance/record-sheet";
import { Offers } from "@/components/ponds/fields";
import { KindIcon, PondPanel } from "@/components/ponds/parts";
import { Button } from "@/components/ui/button";
import { dayMonth, dayName } from "@/lib/calendar";
import { daysFrom } from "@/lib/ponds/growth";
import { byDay, entryLine, KIND_NAMES } from "@/lib/ponds/log";
import type { Crop, Entry, EntryKind, LotSale } from "@/lib/ponds/types";

/** Days on the screen at first: older ones are asked for. */
const DAYS = 5;

/** Everything that was written down about a crop, by day (FR-N04). */
export function LogCard({
  crop,
  entries,
  lots,
  today,
  onEdit,
  onDelete,
}: {
  crop: Crop;
  entries: Entry[];
  lots: LotSale[];
  today: string;
  /** Left out for people who only read, and once the crop has ended. */
  onEdit?: (entry: Entry) => void;
  onDelete?: (entry: Entry) => void;
}) {
  const [kind, setKind] = useState<EntryKind | "">("");
  const [shown, setShown] = useState(DAYS);
  const kinds = (Object.keys(KIND_NAMES) as EntryKind[]).filter((name) =>
    entries.some((entry) => entry.kind === name),
  );
  // The last one of its kind may be gone.
  const filter = kind && kinds.includes(kind) ? kind : "";
  const days = byDay(
    filter ? entries.filter((entry) => entry.kind === filter) : entries,
  );

  return (
    <PondPanel id="log-title" title="Nhật ký">
      {entries.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Chưa ghi gì cho vụ này.
        </p>
      ) : (
        <>
          {kinds.length > 1 ? (
            <Offers
              label="Lọc nhật ký"
              // One line to swipe through on a phone: the log itself starts sooner.
              className="-mx-4 no-scrollbar scroll-px-4 flex-nowrap overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
              options={[
                { value: "" as EntryKind | "", label: "Tất cả" },
                ...kinds.map((name) => ({
                  value: name,
                  label: KIND_NAMES[name],
                })),
              ]}
              value={filter}
              onPick={(name) => {
                setKind(name);
                setShown(DAYS);
              }}
            />
          ) : null}
          <ol className="mt-3">
            {days.slice(0, shown).map(({ day, entries: rows }) => (
              <li key={day} className="border-t py-3 last:pb-0">
                <h3 className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
                  {dayName(day, today)}, {dayMonth(day)}
                  {crop.stocked_on && day >= crop.stocked_on ? (
                    <span className="text-xs font-normal text-muted-foreground">
                      ngày nuôi {daysFrom(crop.stocked_on, day) + 1}
                    </span>
                  ) : null}
                </h3>
                <ul>
                  {rows.map((entry) => {
                    const { title, detail } = entryLine(entry, lots);
                    return (
                      <li
                        key={entry.id}
                        className="flex min-h-13 items-center gap-3 py-1.5"
                      >
                        <KindIcon
                          kind={entry.kind}
                          className="bg-muted text-muted-foreground"
                        />
                        <div className="min-w-0 flex-1 text-sm">
                          <p className="wrap-break-word">{title}</p>
                          {detail ? (
                            <p className="text-xs wrap-break-word text-muted-foreground">
                              {detail}
                            </p>
                          ) : null}
                        </div>
                        {onEdit && onDelete ? (
                          <RowActions
                            label={title}
                            actions={[
                              { label: "Sửa", onSelect: () => onEdit(entry) },
                              {
                                label: "Xóa",
                                destructive: true,
                                onSelect: () => onDelete(entry),
                              },
                            ]}
                          />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ol>
          {days.length > shown ? (
            <Button
              variant="outline"
              className="mt-3 w-full"
              onClick={() => setShown(shown + 30)}
            >
              Xem ngày cũ hơn ({days.length - shown} ngày)
            </Button>
          ) : null}
        </>
      )}
    </PondPanel>
  );
}
