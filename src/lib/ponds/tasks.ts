import { dayMonth } from "@/lib/calendar";
import { formatKg } from "@/lib/fish/kg";
import type { CropState } from "@/lib/ponds/crop";
import { daysFrom } from "@/lib/ponds/growth";
import { preparation, type Step } from "@/lib/ponds/steps";
import type {
  CropBoard,
  EntryKind,
  Measure,
  Pond,
  Reading,
} from "@/lib/ponds/types";
import {
  doseOf,
  formatReading,
  MEASURES,
  volumeOf,
  waterAdvice,
  type Advice,
} from "@/lib/ponds/water";

/**
 * What a pond asks for today (FR-N08), from its log: nobody has to remember when the fish
 * were last weighed or the kiềm last read.
 */

export type Task = {
  id: string;
  title: string;
  detail: string;
  /** The form that a tap opens, and what it starts with. */
  opens: EntryKind | "stock";
  step?: string;
  urgent?: boolean;
};

/** Days between two readings of what a kit shows. */
const KIT_DAYS = 7;
const KIT: Measure[] = ["alkalinity", "iron", "ammonia", "nitrite"];
const SAMPLE_DAYS = 15;
const LIME_DAYS = 14;
const VITAMIN_DAYS = 30;
/** pH within a day: more says that the water has little kiềm. */
const SWING = 1;

const lastDay = (board: CropBoard, step: string) =>
  board.care.findLast((care) => care.step === step)?.day;

/** What helps against a bad reading. */
const HELPS: Partial<Record<Measure, string[]>> = {
  ph: ["lime-water", "soda", "change-water"],
  alkalinity: ["lime-water", "soda"],
  iron: ["change-water", "lime-water"],
  ammonia: ["change-water", "probiotic"],
  nitrite: ["change-water", "salt", "probiotic"],
  clarity: ["change-water"],
};

/** The day on which something was done about a reading; null while nothing was. */
function treatedOn(board: CropBoard, measure: Measure): string | null {
  const reading = board.latest[measure];
  if (!reading) return null;
  const days = (HELPS[measure] ?? [])
    .flatMap((step) => lastDay(board, step) ?? [])
    .filter((day) => day >= reading.day);
  return days.sort().at(-1) ?? null;
}

/** Heavy rain of today or yesterday, and nothing done about it on the banks since. */
const openRain = (board: CropBoard, today: string) => {
  const rain = board.care.findLast(({ kind }) => kind === "rain")?.day;
  if (!rain || daysFrom(rain, today) > 1) return null;
  const banks = lastDay(board, "lime-bank");
  return banks && banks >= rain ? null : rain;
};

/** The widest difference of pH within one of the last days. */
export function swingOf(water: Reading[], today: string) {
  const days = new Map<string, number[]>();
  for (const { day, ph } of water) {
    if (ph === null || daysFrom(day, today) > 2) continue;
    days.set(day, [...(days.get(day) ?? []), ph]);
  }
  let widest: { day: string; low: number; high: number } | null = null;
  for (const [day, values] of days) {
    const [low, high] = [Math.min(...values), Math.max(...values)];
    if (
      high - low > SWING &&
      (!widest || high - low > widest.high - widest.low)
    ) {
      widest = { day, low, high };
    }
  }
  return widest;
}

/** Everything the water asks for now: readings, a wide swing of pH, rain on acid banks. */
export function adviceNow(
  board: CropBoard,
  pond: Pond,
  today: string,
): Advice[] {
  const advice = waterAdvice(board.latest, pond);
  const swing = swingOf(board.water, today);
  if (swing && !advice.some(({ measure }) => measure === "alkalinity")) {
    advice.push({
      measure: "swing",
      level: "fair",
      title: `pH trong ngày chênh ${formatReading(
        Math.round((swing.high - swing.low) * 100) / 100,
      )} (${formatReading(swing.low)} lên ${formatReading(swing.high)})`,
      steps: [
        "Nước yếu đệm hoặc tảo dày: đo độ kiềm.",
        `Kiềm dưới 80 thì tạt dolomite ${doseOf(1, 2, volumeOf(pond) / 100)} lúc chiều tối.`,
      ],
    });
  }
  if (openRain(board, today)) {
    advice.unshift({
      measure: "rain",
      level: "fair",
      title: "Mưa lớn rửa phèn trên bờ xuống ao",
      steps: [
        "Xả bớt nước tầng mặt ngay sau mưa, chạy quạt.",
        "Rải vôi mặt bờ và mái bờ, 10–15 kg cho 1.000 m².",
        "Đo lại pH sau mưa, giảm khoảng 30% thức ăn trong ngày.",
      ],
    });
  }
  return advice;
}

export function preparationOf(
  board: CropBoard,
  pond: Pond,
  isFirst: boolean,
): (Step & { done: string | null })[] {
  return preparation(pond, isFirst).map((step) => ({
    ...step,
    done: lastDay(board, step.id) ?? null,
  }));
}

/** The water is fit for young fish: what was read last, and not long ago. */
export function waterReady(board: CropBoard, today: string) {
  const missing: Measure[] = [];
  const wrong: Measure[] = [];
  for (const measure of ["ph", "alkalinity", "iron"] as const) {
    const reading = board.latest[measure];
    if (!reading || daysFrom(reading.day, today) > 3) missing.push(measure);
    else if (MEASURES[measure].level(reading.value) !== "good") {
      wrong.push(measure);
    }
  }
  return { ready: missing.length + wrong.length === 0, missing, wrong };
}

const isMeasure = (name: Advice["measure"]): name is Measure =>
  name in MEASURES;

/**
 * What the last readings ask for. Once something was done about one, only a new reading can
 * say more: that one is asked for from the next day on.
 */
function waterTasks(board: CropBoard, pond: Pond, today: string) {
  const tasks: Task[] = [];
  const again: Measure[] = [];
  const perHundred = volumeOf(pond) / 100;
  for (const { measure, level, title, steps } of adviceNow(
    board,
    pond,
    today,
  )) {
    if (!isMeasure(measure)) continue;
    const value = board.latest[measure]!.value;
    // Too little of either means acid: lime is the answer to both.
    const sour =
      (measure === "ph" && value < 7.5) ||
      (measure === "alkalinity" && value < 80);
    if (level !== "bad" && !(sour && pond.acid === "heavy")) continue;
    const treated = treatedOn(board, measure);
    if (treated) {
      if (treated < today) again.push(measure);
    } else if (level === "bad") {
      tasks.push({
        id: `water-${measure}`,
        title,
        detail: steps[0],
        opens: "treatment",
        step: measure === "ph" && sour ? "lime-water" : undefined,
        urgent: true,
      });
    } else if (
      !tasks.some(({ step }) => step === "lime-water") &&
      !waitsForAmmonia(board)
    ) {
      tasks.push({
        id: "lime",
        title: `Bón vôi ${doseOf(1, 2, perHundred)}`,
        detail: `${title}. Tạt vôi nông nghiệp hoặc dolomite lúc chiều mát, sáng mai đo lại.`,
        opens: "treatment",
        step: "lime-water",
      });
    }
  }
  return { tasks, again };
}

/** Lime turns more of the ammonia into poison: that comes down first. */
const waitsForAmmonia = ({ latest: { ammonia } }: CropBoard) =>
  ammonia !== undefined && MEASURES.ammonia.level(ammonia.value) !== "good";

const names = (measures: Measure[]) =>
  measures.map((measure) => MEASURES[measure].short).join(", ");

export function tasksOf(
  board: CropBoard,
  state: CropState,
  pond: Pond,
  { today, hour, isFirst }: { today: string; hour: number; isFirst: boolean },
): Task[] {
  if (state.stage === "ended") return [];
  const tasks: Task[] = [];
  const add = (task: Task) => tasks.push(task);

  const water = waterTasks(board, pond, today);
  tasks.push(...water.tasks);

  if (state.stage === "preparing") {
    const next = preparationOf(board, pond, isFirst).find(({ done }) => !done);
    if (next) {
      add({
        id: next.id,
        title: next.title,
        detail: next.how,
        opens: "prepare",
        step: next.id,
      });
    }
    const { ready, missing, wrong } = waterReady(board, today);
    if (lastDay(board, "fill")) {
      if (missing.length > 0) {
        add({
          id: "ready-read",
          title: `Đo ${names(missing)} trước khi thả`,
          detail: "Thả giống khi pH 7,5–8,5, kiềm 80–130, sắt dưới 0,25.",
          opens: "water",
        });
      } else if (wrong.length > 0) {
        add({
          id: "ready-wrong",
          title: `Chưa thả được: ${names(wrong)} chưa đạt`,
          detail: "Xử lý nước rồi đo lại trước khi thả giống.",
          opens: "treatment",
        });
      }
    }
    if (!next && ready) {
      add({
        id: "stock",
        title: "Nước đạt, thả giống được",
        detail: "Thả lúc sáng sớm hoặc chiều mát, ngâm bao 15–20 phút.",
        opens: "stock",
      });
    }
    return tasks;
  }

  const { advice, today: fed } = state.feed;
  if (advice) {
    const left = advice.kg - fed;
    if (advice.cut?.share === 0) {
      add({
        id: "feed-stop",
        title: "Ngưng cho ăn hôm nay",
        detail: `Vì ${advice.cut.reason}.`,
        opens: "water",
        urgent: true,
      });
    } else if (left > advice.kg * 0.1) {
      add({
        id: "feed",
        title:
          fed > 0
            ? `Cho ăn thêm ${formatKg(Math.round(left * 10) / 10)} kg`
            : `Cho ăn ${formatKg(advice.kg)} kg, chia ${advice.meals} bữa`,
        detail:
          fed > 0
            ? `Hôm nay đã cho ${formatKg(fed)} trong ${formatKg(advice.kg)} kg.`
            : advice.cut
              ? `Đã bớt vì ${advice.cut.reason}.`
              : `Viên ${advice.millimetres} mm, đạm ${advice.protein}.`,
        opens: "feed",
      });
    }
  }

  const readToday = board.water.filter(
    ({ day, ph }) => day === today && ph !== null,
  );
  const heavy = pond.acid === "heavy";
  const lastPh = board.latest.ph?.day;
  if (readToday.length === 0) {
    if (heavy || !lastPh || daysFrom(lastPh, today) >= 2) {
      add({
        id: "ph",
        title: "Đo pH",
        detail: heavy
          ? "Ao phèn đo mỗi ngày hai lần: 8–9 giờ sáng và 16–17 giờ chiều."
          : "Đo lúc 8–9 giờ sáng, giữa ao, sâu nửa mét.",
        opens: "water",
      });
    }
  } else if (
    heavy &&
    hour >= 15 &&
    !readToday.some(({ at }) => at !== null && at >= "12")
  ) {
    add({
      id: "ph-afternoon",
      title: "Đo pH chiều",
      detail: "Chênh với buổi sáng quá 1 là nước thiếu kiềm.",
      opens: "water",
    });
  }

  const again = water.again.filter(
    (measure) => measure !== "ph" || !tasks.some(({ id }) => id === "ph"),
  );
  if (again.length > 0) {
    add({
      id: "again",
      title: `Đo lại ${names(again)}`,
      detail: "Đã xử lý nước, đo lại để biết đã đạt chưa.",
      opens: "water",
    });
  }

  const rain = openRain(board, today);
  if (rain) {
    add({
      id: "rain",
      title: "Rải vôi bờ ao sau mưa",
      detail: "10–15 kg cho 1.000 m² bờ, rồi đo lại pH.",
      opens: "treatment",
      step: "lime-bank",
      urgent: heavy,
    });
  }

  const due = KIT.filter((measure) => {
    if (again.includes(measure)) return false;
    const reading = board.latest[measure];
    return !reading || daysFrom(reading.day, today) >= KIT_DAYS;
  });
  if (due.length > 0) {
    add({
      id: "kit",
      title: `Đo ${names(due)}`,
      detail: "Mỗi tuần một lần bằng bộ test.",
      opens: "water",
    });
  }

  const lastSample = state.weighed?.day ?? board.crop.stocked_on!;
  const since = daysFrom(lastSample, today);
  if (since >= SAMPLE_DAYS) {
    add({
      id: "sample",
      title: "Chài cá cân mẫu",
      detail: `${since} ngày chưa cân. Cân 30–50 con để biết cỡ cá và lượng thức ăn.`,
      opens: "sample",
    });
  }

  const lime = lastDay(board, "lime-water") ?? board.crop.stocked_on!;
  const { ph, alkalinity } = board.latest;
  if (
    heavy &&
    daysFrom(lime, today) >= LIME_DAYS &&
    !((ph?.value ?? 0) > 8.5) &&
    !((alkalinity?.value ?? 0) > 130) &&
    !waitsForAmmonia(board) &&
    // A reading that is low asks for lime already.
    !tasks.some(({ step }) => step === "lime-water")
  ) {
    add({
      id: "lime",
      title: `Bón vôi định kỳ ${doseOf(1, 2, volumeOf(pond) / 100)}`,
      detail: "Vôi nông nghiệp hoặc dolomite, hai tuần một lần, tạt chiều mát.",
      opens: "treatment",
      step: "lime-water",
    });
  }

  const vitamin = lastDay(board, "vitamin-c") ?? board.crop.stocked_on!;
  if (daysFrom(vitamin, today) >= VITAMIN_DAYS) {
    add({
      id: "vitamin",
      title: "Trộn vitamin C vào thức ăn",
      detail: "3–5 g cho 1 kg thức ăn, mỗi tháng một đợt, tăng sức đề kháng.",
      opens: "medicine",
      step: "vitamin-c",
    });
  }
  // What cannot wait comes first; the others keep the order of the day.
  return tasks.sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent));
}

/** Before the trader comes (FR-N09): what keeps the price up. */
export function beforeSale(state: CropState): string[] {
  return [
    state.withdrawal
      ? `Chưa bán trước ${dayMonth(state.withdrawal.until)}: còn trong thời gian ngưng thuốc (${state.withdrawal.item}).`
      : "Không dùng thuốc trị bệnh nữa. Đã dùng thì chờ đủ ngày ngưng ghi trên nhãn.",
    "Trước 1–2 tuần: thay nước sạch nhiều lần cho thịt bớt mùi bùn.",
    "Trước 24 giờ: ngưng cho ăn, cá sạch ruột đi xe không hao.",
    "Kéo lưới sáng sớm, nhẹ tay, có quạt nước. Lựa riêng cá đồng cỡ để được giá.",
  ];
}
