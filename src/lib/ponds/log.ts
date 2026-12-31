import { formatKg } from "@/lib/fish/kg";
import { daysFrom } from "@/lib/ponds/growth";
import type { Crop, Entry, EntryKind, LotSale } from "@/lib/ponds/types";
import {
  formatReading,
  levelOf,
  MEASURES,
  MEASURE_ORDER,
  withUnit,
} from "@/lib/ponds/water";
import { formatDate, formatUnitPrice, formatVND } from "@/lib/format";

/** The log in words (FR-N04): a line for each entry, on the screen and on paper. */

export const KIND_NAMES: Record<EntryKind, string> = {
  prepare: "Cải tạo ao",
  feed: "Cho ăn",
  medicine: "Trộn thuốc",
  treatment: "Xử lý nước",
  water: "Đo nước",
  loss: "Cá chết",
  sample: "Cân mẫu",
  rain: "Mưa lớn",
  harvest: "Bán cá",
  cost: "Chi phí",
  note: "Ghi chú",
};

const count = (fish: number) => fish.toLocaleString("vi-VN");

/** "30 kg", "30%". */
export const amountText = ({ amount, unit }: Pick<Entry, "amount" | "unit">) =>
  amount === undefined
    ? ""
    : `${formatReading(amount)}${unit === "%" ? "" : " "}${unit ?? ""}`;

export const gramsText = (grams: number): string =>
  grams >= 1000
    ? `${formatKg(Math.round(grams / 10) / 100)} kg`
    : `${formatKg(grams >= 20 ? Math.round(grams) : Math.round(grams * 10) / 10)} g`;

/** What was read, the bad ones marked by a word: colour is not on paper. */
export const readingsText = (entry: Entry): string =>
  MEASURE_ORDER.filter((measure) => entry[measure] !== undefined)
    .map((measure) => {
      const value = entry[measure]!;
      const { tone, label } = levelOf(measure, value);
      return `${MEASURES[measure].short} ${withUnit(measure, value)}${
        tone === "critical" ? ` (${label.toLowerCase()})` : ""
      }`;
    })
    .join(", ");

/** Money of an entry; null when it has no price. */
export const moneyOfEntry = ({
  amount,
  unit_price,
}: Pick<Entry, "amount" | "unit_price">): number | null =>
  amount === undefined || unit_price === undefined
    ? null
    : Math.round(amount * unit_price);

export type EntryLine = { title: string; detail: string };

/** One entry as a title and a smaller line. */
export function entryLine(entry: Entry, lots: LotSale[] = []): EntryLine {
  const money = moneyOfEntry(entry);
  const price =
    money === null || entry.kind === "cost"
      ? null
      : `${formatVND(money)} (${formatUnitPrice(entry.unit_price!)}/${entry.unit})`;
  const about = (...parts: (string | null | undefined | false)[]) =>
    [entry.at, ...parts, entry.note].filter(Boolean).join(" · ");
  switch (entry.kind) {
    case "feed":
      return {
        title: `Cho ăn ${amountText(entry)} ${entry.item}`,
        detail: about(price),
      };
    case "water":
      return { title: readingsText(entry), detail: about() };
    case "loss":
      return {
        title: `Cá chết ${count(entry.fish_count!)} con`,
        detail: about(),
      };
    case "sample": {
      const grams = (entry.amount! * 1000) / entry.fish_count!;
      return {
        title: `Cân mẫu: ${gramsText(grams)} một con`,
        detail: about(
          `${count(entry.fish_count!)} con nặng ${formatKg(entry.amount!)} kg`,
        ),
      };
    }
    case "rain":
      return { title: "Mưa lớn", detail: about() };
    case "harvest": {
      const lot = lots.find(({ id }) => id === entry.lot_id);
      if (entry.lot_id) {
        return lot
          ? {
              title: `Bán ${formatKg(lot.kg)} kg cá`,
              detail: about(
                `Đợt cân ${lot.label}`,
                lot.money === null ? "chưa có giá" : formatVND(lot.money),
              ),
            }
          : { title: "Bán cá", detail: about("Đợt cân đã xóa") };
      }
      return {
        title: `Bán ${amountText(entry)} cá`,
        detail: about(price ?? "chưa có giá"),
      };
    }
    case "cost":
      return {
        title: `${entry.item}: ${formatVND(money ?? 0)}`,
        detail: about(),
      };
    case "note":
      return { title: entry.note!, detail: entry.at ?? "" };
    default:
      return {
        title: [entry.item, amountText(entry)].filter(Boolean).join(" "),
        detail: about(
          price,
          Boolean(entry.withdrawal_days) &&
            `ngưng ${entry.withdrawal_days} ngày trước khi bán`,
        ),
      };
  }
}

/** Entries under the day that they are of, in the order they came. */
export function byDay(entries: Entry[]): { day: string; entries: Entry[] }[] {
  const days: { day: string; entries: Entry[] }[] = [];
  for (const entry of entries) {
    const last = days.at(-1);
    if (last?.day === entry.day) last.entries.push(entry);
    else days.push({ day: entry.day, entries: [entry] });
  }
  return days;
}

/** The last entry that names something: its price is offered for the next one. */
export const lastOf = (
  entries: Entry[],
  kind: EntryKind,
  item?: string,
): Entry | undefined =>
  entries.find(
    (entry) =>
      entry.kind === kind && (item === undefined || entry.item === item),
  );

/** Names used before for a kind of entry, the latest first. */
export const itemsUsed = (entries: Entry[], kind: EntryKind): string[] => [
  ...new Set(
    entries.flatMap((entry) =>
      entry.kind === kind && entry.item ? [entry.item] : [],
    ),
  ),
];

// ------------------------------------------------------------------ On paper

/** The tables of the resort's own paper logbook ("Nhật ký nuôi", FR-N11). */
export type Logbook = {
  preparation: { day: string; what: string; amount: string; note: string }[];
  days: {
    day: string;
    /** Day of the crop. */
    nth: number;
    feeds: string;
    kg: string;
    medicine: string;
    water: string;
    note: string;
  }[];
};

const join = (parts: (string | undefined | false)[]) =>
  parts.filter(Boolean).join("; ");

export function logbookOf(
  entries: Entry[],
  crop: Pick<Crop, "stocked_on">,
  lots: LotSale[] = [],
): Logbook {
  // The log has the newest first, paper the oldest.
  const days = byDay(entries.toReversed());
  const isBefore = (day: string) => !crop.stocked_on || day < crop.stocked_on;
  return {
    preparation: days.flatMap(({ day, entries: rows }) =>
      rows
        .filter((row) => row.kind === "prepare" || isBefore(day))
        .map((row) => {
          const named = row.item !== undefined && row.kind !== "cost";
          return {
            day: formatDate(day),
            what: named
              ? row.item!
              : row.kind === "note"
                ? "Ghi chú"
                : entryLine(row, lots).title,
            amount: named ? amountText(row) : "",
            note: row.note ?? "",
          };
        }),
    ),
    days: days
      .filter(({ day }) => !isBefore(day))
      .flatMap(({ day, entries: rows }) => {
        const of = (kind: EntryKind) => rows.filter((row) => row.kind === kind);
        const feeds = of("feed");
        const kept = rows.filter(({ kind }) => kind !== "prepare");
        if (kept.length === 0) return [];
        return [
          {
            day: formatDate(day),
            nth: daysFrom(crop.stocked_on!, day) + 1,
            feeds: join([...new Set(feeds.map(({ item }) => item))]),
            kg:
              feeds.length > 0
                ? `${formatKg(feeds.reduce((sum, { amount }) => sum + amount!, 0))} kg`
                : "",
            medicine: join(
              of("medicine").map((row) =>
                [row.item, amountText(row)].filter(Boolean).join(" "),
              ),
            ),
            water: join([
              ...of("treatment").map((row) =>
                [row.item, amountText(row)].filter(Boolean).join(" "),
              ),
              ...of("water").map(readingsText),
            ]),
            note: join([
              ...kept
                .filter(({ kind }) =>
                  ["loss", "sample", "rain", "harvest", "cost"].includes(kind),
                )
                .map((row) => entryLine(row, lots).title),
              ...kept.map(({ note }) => note),
            ]),
          },
        ];
      }),
  };
}
