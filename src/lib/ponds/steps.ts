import { formatKg } from "@/lib/fish/kg";
import type { EntryKind, Pond } from "@/lib/ponds/types";
import { doseOf, roundDose, volumeOf } from "@/lib/ponds/water";

/**
 * Getting a pond ready where the soil is acid (FR-N03). In the pyrite of such soil there is
 * sulphuric acid as soon as air reaches it, so it is washed out under water, never dried
 * until it cracks, and gets twice the lime of an ordinary pond.
 */

export type Step = {
  id: string;
  title: string;
  how: string;
  /** What to write into the log for it. */
  item: string;
  amount?: number;
  unit?: string;
};

/** Kilos of lime for 100 m² of bottom. */
const LIME = { heavy: [15, 20], light: [7, 10] } as const;

export function preparation(pond: Pond, isFirst: boolean): Step[] {
  const heavy = pond.acid === "heavy";
  const [low, high] = LIME[pond.acid];
  const area = pond.area_m2 / 100;
  const color = roundDose((3.5 * volumeOf(pond)) / 1000);
  return [
    {
      id: "drain",
      title: "Tháo cạn, vét bùn",
      how: heavy
        ? "Chừa lớp bùn 15–20 cm. Đừng cày sâu hay lật lớp đất phèn bên dưới lên."
        : "Chừa lớp bùn 15–20 cm, bắt hết cá tạp, lấp hang hốc.",
      item: "Tháo cạn, vét bùn",
    },
    heavy
      ? {
          id: "flush",
          title: "Ngâm rửa phèn 2–3 lần",
          how: "Cho nước vào ngâm 3–5 ngày rồi xả bỏ, làm lại đến khi nước ngâm có pH trên 6. Không phơi đáy nứt nẻ: đất phèn gặp không khí lại sinh thêm axit.",
          item: "Ngâm rửa phèn",
        }
      : {
          id: "dry",
          title: "Phơi đáy ao",
          how: "Phơi 5–7 ngày đến khi mặt bùn nứt chân chim.",
          item: "Phơi đáy ao",
        },
    {
      id: "lime-bottom",
      title: `Bón vôi đáy ao ${doseOf(low, high, area)}`,
      how: `${low}–${high} kg cho 100 m², rải đều đáy và mái bờ lúc đất còn ẩm.`,
      item: "Vôi bột rải đáy ao",
      amount: roundDose(((low + high) / 2) * area),
      unit: "kg",
    },
    {
      id: "lime-bank",
      title: "Rải vôi mặt bờ, mái bờ",
      how:
        heavy && isFirst
          ? "Ao mới, bờ còn nhiều phèn: 50–70 kg cho 1.000 m² bờ, xong trước cơn mưa đầu."
          : "10–15 kg cho 1.000 m² bờ, trước khi có mưa.",
      item: "Vôi rải bờ ao",
    },
    {
      id: "fill",
      title: "Lấy nước qua túi lọc",
      how: "Nước để lắng trước, không lấy nước giếng hay nước kênh có váng vàng. Mực nước 1,2–1,5 m, chạy quạt 2–3 ngày cho sắt lắng xuống.",
      item: "Lấy nước vào ao",
    },
    {
      id: "color",
      title: "Gây màu nước",
      how: `7–10 ngày trước khi thả: 2 phần cám gạo, 1 phần bột cá, 2 phần bột đậu nành, nấu chín ủ 2–3 ngày. Tạt khoảng ${formatKg(color)} kg mỗi ngày, liền 3 ngày, đến khi độ trong còn 30–40 cm.`,
      item: "Gây màu nước (cám, bột cá, đậu nành)",
      amount: color,
      unit: "kg",
    },
    {
      id: "trial",
      title: "Thả thử trong giai 24 giờ",
      how: "20–30 con giống trong giai đặt giữa ao. Sau một ngày cá khỏe hết thì thả cả lứa.",
      item: "Thả thử cá giống trong giai",
    },
  ];
}

/** What is put into the water while the fish are in it, offered for one tap (FR-N04). */
export const TREATMENTS: {
  step: string;
  item: string;
  unit: string;
  /** Kilos or percent to start with. */
  amount?: (pond: Pond) => number;
}[] = [
  {
    step: "lime-water",
    item: "Vôi nông nghiệp (CaCO₃)",
    unit: "kg",
    amount: (pond) => roundDose((1.5 * volumeOf(pond)) / 100),
  },
  {
    step: "lime-water",
    item: "Dolomite",
    unit: "kg",
    amount: (pond) => roundDose((1.5 * volumeOf(pond)) / 100),
  },
  { step: "lime-bank", item: "Vôi rải bờ ao", unit: "kg" },
  { step: "change-water", item: "Thay nước", unit: "%", amount: () => 30 },
  { step: "probiotic", item: "Men vi sinh", unit: "kg" },
  { step: "soda", item: "Baking soda (NaHCO₃)", unit: "kg" },
  { step: "salt", item: "Muối hột", unit: "kg" },
  { step: "disinfect", item: "Sát khuẩn nước", unit: "kg" },
];

/** What is mixed into the feed. */
export const MEDICINES: { step: string; item: string; unit: string }[] = [
  { step: "vitamin-c", item: "Vitamin C", unit: "g" },
  { step: "enzyme", item: "Men tiêu hóa", unit: "g" },
  { step: "medicine", item: "Thuốc trị bệnh", unit: "g" },
];

export const COSTS = ["Tiền điện", "Công cho ăn, chăm sóc", "Xăng dầu"];

/** A job that is offered with one tap: what it writes into the log. */
export type Offer = {
  step: string;
  item: string;
  amount?: number;
  unit?: string;
};

/** Grams of vitamin C for a kilo of feed. */
const VITAMIN_C = 4;

/** What is offered for a kind of entry, with the amounts of this pond. */
export function offersFor(
  kind: EntryKind,
  pond: Pond,
  { isFirst, feedKg }: { isFirst: boolean; feedKg: number | null },
): Offer[] {
  switch (kind) {
    case "prepare":
      return preparation(pond, isFirst).map(({ id, item, amount, unit }) => ({
        step: id,
        item,
        amount,
        unit: unit ?? "kg",
      }));
    case "treatment":
      return TREATMENTS.map(({ step, item, unit, amount }) => ({
        step,
        item,
        unit,
        amount: amount?.(pond),
      }));
    case "medicine":
      return MEDICINES.map((medicine) => ({
        ...medicine,
        amount:
          medicine.step === "vitamin-c" && feedKg
            ? roundDose(feedKg * VITAMIN_C)
            : undefined,
      }));
    default:
      return [];
  }
}

/** A name that was typed says which job it was, so that the reminders know that it is done. */
const WORDS: [words: RegExp, step: string][] = [
  [/bờ/, "lime-bank"],
  [/vôi|dolomite|caco/, "lime-water"],
  [/thay nước/, "change-water"],
  [/baking|soda|nahco/, "soda"],
  [/muối/, "salt"],
  [/men|vi sinh/, "probiotic"],
];

export function stepOf(
  kind: EntryKind,
  item: string,
  chosen: string | undefined,
): string | undefined {
  if (!item.trim()) return undefined;
  if (chosen) return chosen;
  const text = item.toLocaleLowerCase("vi");
  if (kind === "treatment") {
    return WORDS.find(([words]) => words.test(text))?.[1];
  }
  return kind === "medicine" && /vitamin c\b/.test(text)
    ? "vitamin-c"
    : undefined;
}
