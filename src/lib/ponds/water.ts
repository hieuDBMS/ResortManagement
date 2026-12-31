import type { Labelled } from "@/lib/domain";
import { formatKg } from "@/lib/fish/kg";
import type { Measure, Pond } from "@/lib/ponds/types";

/**
 * What the water of a pond should be, and what to do when it is not (FR-N05).
 *
 * The good ranges are those of the resort's own logbook. How far off a reading may be before
 * it is dangerous, and the doses, follow the national extension service, the provinces of the
 * delta where the soil is as acid as in Tây Ninh, and the FAO (docs/fish-farming.md).
 */

export type Level = "good" | "fair" | "bad";

const within = (value: number, [low, high]: [number, number]) =>
  value >= low && value <= high;

type MeasureInfo = {
  name: string;
  /** Where there is little room. */
  short: string;
  unit: string;
  /** The good range in words, and as numbers for a chart: null is no limit. */
  good: string;
  band: [low: number | null, high: number | null];
  level: (value: number) => Level;
  /** Decimals that a kit or a meter shows. */
  digits: number;
  max: number;
};

const range =
  (good: [number, number], fair: [number, number]) =>
  (value: number): Level =>
    within(value, good) ? "good" : within(value, fair) ? "fair" : "bad";
/** The less, the better: a poison. */
const under = (good: number, fair: number) => (value: number) =>
  value < good ? "good" : value <= fair ? "fair" : "bad";

export const MEASURES: Record<Measure, MeasureInfo> = {
  ph: {
    name: "pH",
    short: "pH",
    unit: "",
    good: "7,5–8,5",
    band: [7.5, 8.5],
    level: range([7.5, 8.5], [6.5, 9]),
    digits: 2,
    max: 14,
  },
  alkalinity: {
    name: "Độ kiềm",
    short: "Kiềm",
    unit: "mg/L",
    good: "80–130",
    band: [80, 130],
    level: range([80, 130], [50, 180]),
    digits: 1,
    max: 2000,
  },
  oxygen: {
    name: "Oxy hòa tan",
    short: "Oxy",
    unit: "mg/L",
    good: "trên 5",
    band: [5, null],
    level: (value) => (value > 5 ? "good" : value >= 3 ? "fair" : "bad"),
    digits: 1,
    max: 30,
  },
  iron: {
    name: "Sắt (phèn)",
    short: "Sắt",
    unit: "mg/L",
    good: "dưới 0,25",
    band: [null, 0.25],
    level: under(0.25, 1),
    digits: 3,
    max: 100,
  },
  ammonia: {
    name: "NH₃ tổng",
    short: "NH₃",
    unit: "mg/L",
    good: "dưới 0,5",
    band: [null, 0.5],
    level: under(0.5, 1),
    digits: 3,
    max: 100,
  },
  nitrite: {
    name: "NO₂",
    short: "NO₂",
    unit: "mg/L",
    good: "dưới 0,5",
    band: [null, 0.5],
    level: under(0.5, 1),
    digits: 3,
    max: 100,
  },
  temperature: {
    name: "Nhiệt độ nước",
    short: "Nhiệt độ",
    unit: "°C",
    good: "25–32",
    band: [25, 32],
    level: range([25, 32], [22, 35]),
    digits: 1,
    max: 50,
  },
  clarity: {
    name: "Độ trong",
    short: "Độ trong",
    unit: "cm",
    good: "30–40",
    band: [30, 40],
    level: range([30, 40], [20, 60]),
    digits: 1,
    max: 500,
  },
};

/** In the order of the logbook. */
export const MEASURE_ORDER: Measure[] = [
  "ph",
  "alkalinity",
  "iron",
  "oxygen",
  "ammonia",
  "nitrite",
  "temperature",
  "clarity",
];

/** "0,125": a poison counts in hundredths, so three decimals, unlike a weight. */
const threeDecimals = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 3,
});
export const formatReading = (value: number): string =>
  threeDecimals.format(value);

/** "45 mg/L", "7,8". */
export const withUnit = (measure: Measure, value: number): string =>
  [formatReading(value), MEASURES[measure].unit].filter(Boolean).join(" ");

/** Below it a reading is low. Of a poison there is only too much, of oxygen too little. */
const MIDDLE: Record<Measure, number> = {
  ph: 8,
  alkalinity: 105,
  oxygen: Infinity,
  iron: 0,
  ammonia: 0,
  nitrite: 0,
  temperature: 29,
  clarity: 35,
};

/** The words beside a reading: a colour alone says nothing. */
export function levelOf(measure: Measure, value: number): Labelled {
  const level = MEASURES[measure].level(value);
  if (level === "good") return { label: "Tốt", tone: "good" };
  const low = value < MIDDLE[measure];
  return level === "fair"
    ? { label: low ? "Hơi thấp" : "Hơi cao", tone: "warning" }
    : { label: low ? "Quá thấp" : "Quá cao", tone: "critical" };
}

/**
 * The part of the ammonia that is poison (NH₃, not NH₄⁺), after Emerson: a kit shows both
 * together. It grows with pH and warmth, which is why lime is no help against ammonia.
 */
export function toxicAmmonia(total: number, ph: number, celsius = 30): number {
  const pKa = 0.09018 + 2729.92 / (273.15 + celsius);
  return total / (1 + 10 ** (pKa - ph));
}

/** From here on tilapia grow more slowly. */
export const TOXIC_AMMONIA = 0.1;

/** Cubic metres. */
export const volumeOf = ({
  area_m2,
  depth_m,
}: Pick<Pond, "area_m2" | "depth_m">) => area_m2 * depth_m;

/** A dose in kilos, rounded the way a sack is poured: 137 → 140, 23,4 → 23, 4,37 → 4,4. */
export function roundDose(kg: number): number {
  const step = kg >= 100 ? 10 : kg >= 10 ? 1 : 0.1;
  return Math.round(Math.round(kg / step) * step * 10) / 10;
}

/** "90–135 kg" for this pond. */
export function doseOf(from: number, to: number, size: number): string {
  const [low, high] = [roundDose(from * size), roundDose(to * size)];
  return low === high
    ? `${formatKg(low)} kg`
    : `${formatKg(low)}–${formatKg(high)} kg`;
}

export type Advice = {
  measure: Measure | "swing" | "rain";
  level: Exclude<Level, "good">;
  title: string;
  steps: string[];
};

type Latest = Partial<Record<Measure, { value: number }>>;

/** One milligram of alkalinity in a litre takes 1.68 mg of baking soda. */
const SODA_PER_MG = 1.68;
/** More at once is a shock. */
const SODA_STEP = 20;

/**
 * What to do about each reading that is not good, the most dangerous first. Doses are for
 * this pond: nobody has to work them out at the water.
 */
export function waterAdvice(latest: Latest, pond: Pond): Advice[] {
  const volume = volumeOf(pond);
  const per100 = volume / 100;
  const per1000 = volume / 1000;
  const list: Advice[] = [];
  const value = (measure: Measure) => latest[measure]?.value;
  const add = (
    measure: Measure,
    title: string,
    steps: (string | false | undefined)[],
  ) => {
    const level = MEASURES[measure].level(value(measure)!);
    if (level === "good") return;
    list.push({
      measure,
      level,
      title,
      steps: steps.filter((step): step is string => Boolean(step)),
    });
  };

  const ph = value("ph");
  const ammonia = value("ammonia");
  const highAmmonia =
    ammonia !== undefined && MEASURES.ammonia.level(ammonia) !== "good";

  if (ph !== undefined && ph < 7.5) {
    const bad = ph < 6.5;
    add("ph", `pH ${formatReading(ph)}, nước bị phèn`, [
      bad && "Giảm nửa thức ăn, chạy quạt nước.",
      `Hòa vôi nông nghiệp (CaCO₃) hoặc dolomite tạt đều khắp ao lúc chiều mát: ${
        bad ? doseOf(2, 3, per100) : doseOf(1, 2, per100)
      }.${bad ? " Chia làm hai lần, hôm sau đo lại và lặp lại đến khi pH trên 7." : " Sáng hôm sau đo lại."}`,
      "Không dùng vôi nóng (CaO) khi ao đang có cá: pH vọt lên làm cá sốc.",
      bad &&
        "Thay 20–30% nước nếu nước nguồn có pH trên 6,5 và không có váng vàng.",
      "Rải vôi mặt bờ và mái bờ, 10–15 kg cho 1.000 m², để mưa không rửa phèn xuống ao.",
    ]);
  } else if (ph !== undefined) {
    add("ph", `pH ${formatReading(ph)}, cao`, [
      "Ngưng bón vôi.",
      "Thay khoảng 20% nước tầng mặt vào buổi trưa, bớt tảo.",
      "Đo NH₃: pH càng cao thì NH₃ càng độc.",
    ]);
  }

  const alkalinity = value("alkalinity");
  if (alkalinity !== undefined && alkalinity < 80) {
    const raise = Math.min(SODA_STEP, 100 - alkalinity);
    const soda = roundDose((raise * SODA_PER_MG * volume) / 1000);
    add(
      "alkalinity",
      `Kiềm ${formatReading(alkalinity)} mg/L, pH sẽ lên xuống thất thường`,
      [
        `Dolomite hoặc vôi nông nghiệp ${doseOf(1, 2, per100)}, tạt chiều tối, 2–3 ngày một lần đến khi kiềm trên 80.`,
        `Cần nhanh: baking soda (NaHCO₃) khoảng ${formatKg(soda)} kg nâng được ${raise} mg/L. Mỗi ngày không nâng quá ${SODA_STEP} mg/L.`,
      ],
    );
  } else if (alkalinity !== undefined) {
    add("alkalinity", `Kiềm ${formatReading(alkalinity)} mg/L, cao`, [
      "Ngưng bón vôi, dolomite. Thay dần 10–20% nước nếu pH cũng cao.",
    ]);
  }

  const iron = value("iron");
  if (iron !== undefined) {
    add("iron", `Sắt ${formatReading(iron)} mg/L, dễ nghẹt mang`, [
      "Ngưng lấy nước giếng, nước kênh có váng vàng. Nước mới phải qua ao lắng và phơi quạt trước.",
      "Chạy quạt nước để sắt lắng xuống, giữ pH trên 7.",
      iron > 1 && "Thay khoảng 30% nước bằng nước mặt sạch, làm 2–3 ngày.",
      "Bắt vài con xem mang: mang nâu, bám vàng là cá đang bị phèn sắt.",
    ]);
  }

  const oxygen = value("oxygen");
  if (oxygen !== undefined) {
    add(
      "oxygen",
      `Oxy ${formatReading(oxygen)} mg/L, thấp`,
      oxygen < 3
        ? [
            "Chạy hết quạt nước ngay, bơm thêm nước mới.",
            "Ngưng cho ăn đến khi cá hết nổi đầu.",
            "Không tạt vôi hay thuốc lúc này.",
          ]
        : [
            "Chạy quạt nước từ 22 giờ đến sáng, lúc oxy thấp nhất.",
            "Bớt bữa chiều, không cho ăn dư.",
          ],
    );
  }

  if (ammonia !== undefined) {
    const toxic =
      ph !== undefined
        ? toxicAmmonia(ammonia, ph, value("temperature") ?? 30)
        : null;
    add("ammonia", `NH₃ tổng ${formatReading(ammonia)} mg/L, khí độc cao`, [
      toxic !== null &&
        `Ở pH ${formatReading(ph!)}, phần độc khoảng ${formatReading(
          Math.round(toxic * 1000) / 1000,
        )} mg/L${toxic >= TOXIC_AMMONIA ? ", đã đủ làm cá bỏ ăn" : ""}.`,
      "Giảm nửa thức ăn 2–3 ngày, thay 20–30% nước, chạy quạt.",
      "Không bón vôi lúc này: pH tăng làm NH₃ độc hơn.",
      "Tạt men vi sinh hoặc yucca theo liều trên bao bì.",
    ]);
  }

  const nitrite = value("nitrite");
  if (nitrite !== undefined) {
    add("nitrite", `NO₂ ${formatReading(nitrite)} mg/L, máu cá khó giữ oxy`, [
      `Muối hột ${doseOf(10, 20, per1000)}, hòa tan tạt đều, giúp cá chịu NO₂ tốt hơn.`,
      "Giảm nửa thức ăn, thay 20–30% nước, chạy quạt.",
    ]);
  }

  const temperature = value("temperature");
  if (temperature !== undefined) {
    add(
      "temperature",
      `Nước ${formatReading(temperature)} °C, ${temperature > 29 ? "nóng" : "lạnh"}`,
      temperature > 29
        ? [
            "Cho ăn lúc sáng sớm và chiều mát, bỏ bữa trưa.",
            "Giữ nước sâu trên 1,5 m, chạy quạt.",
          ]
        : [
            "Cá ăn yếu: giảm thức ăn, ngưng hẳn nếu dưới 20 °C.",
            "Dâng nước cao cho đáy ấm hơn.",
          ],
    );
  }

  const clarity = value("clarity");
  if (clarity !== undefined) {
    add(
      "clarity",
      clarity > 35
        ? `Độ trong ${formatReading(clarity)} cm, nước quá trong`
        : `Độ trong ${formatReading(clarity)} cm, tảo dày`,
      clarity > 35
        ? [
            "Nước trong thường là do phèn: đo pH, kiềm và sắt trước.",
            "pH, kiềm đạt rồi mới gây màu lại bằng cám, bột đậu nành ủ.",
          ]
        : [
            "Bớt thức ăn, thay khoảng 20% nước tầng mặt.",
            "Đêm và gần sáng chạy quạt: tảo dày hút hết oxy.",
          ],
    );
  }

  // Lime makes ammonia worse: say so where both are asked for.
  if (highAmmonia) {
    for (const advice of list) {
      if (
        (advice.measure === "ph" && ph! < 7.5 && ph! >= 6.5) ||
        (advice.measure === "alkalinity" && alkalinity! < 80)
      ) {
        advice.steps.unshift(
          "NH₃ đang cao: hạ NH₃ trước rồi mới bón vôi, dolomite.",
        );
      }
    }
  }
  return list.sort(
    (a, b) => Number(b.level === "bad") - Number(a.level === "bad"),
  );
}
