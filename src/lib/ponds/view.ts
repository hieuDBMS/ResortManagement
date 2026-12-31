import {
  cropState,
  outlookOf,
  type CropState,
  type Outlook,
} from "@/lib/ponds/crop";
import type { Farm } from "@/lib/ponds/queries";
import type { Step } from "@/lib/ponds/steps";
import {
  adviceNow,
  beforeSale,
  preparationOf,
  tasksOf,
  waterReady,
  type Task,
} from "@/lib/ponds/tasks";
import type { CropBoard, LotSale, Measure, Pond } from "@/lib/ponds/types";
import type { Advice } from "@/lib/ponds/water";

/** Everything that a screen says about a crop, worked out once on the server. */
export type CropView = {
  board: CropBoard;
  pond: Pond;
  state: CropState;
  outlook: Outlook | null;
  tasks: Task[];
  advice: Advice[];
  /** Null once the fish are in the pond. */
  preparation: {
    steps: (Step & { done: string | null })[];
    water: { ready: boolean; missing: Measure[]; wrong: Measure[] };
  } | null;
  beforeSale: string[];
};

export function cropView(
  board: CropBoard,
  pond: Pond,
  {
    today,
    hour,
    isFirst,
    lots,
  }: { today: string; hour: number; isFirst: boolean; lots: LotSale[] },
): CropView {
  const state = cropState(board, pond, today, lots);
  return {
    board,
    pond,
    state,
    outlook: outlookOf(board, state, pond, today),
    tasks: tasksOf(board, state, pond, { today, hour, isFirst }),
    advice: state.stage === "ended" ? [] : adviceNow(board, pond, today),
    preparation:
      state.stage === "preparing"
        ? {
            steps: preparationOf(board, pond, isFirst),
            water: waterReady(board, today),
          }
        : null,
    beforeSale: beforeSale(state),
  };
}

/** The list of ponds: the crop that runs in each, and every crop that has ended. */
export function farmViews(
  { ponds, crops }: Farm,
  now: { today: string; hour: number; lots: LotSale[] },
): { ponds: { pond: Pond; crop: CropView | null }[]; past: CropView[] } {
  const views = crops.flatMap((board) => {
    const pond = ponds.find(({ id }) => id === board.crop.pond_id);
    if (!pond) return [];
    const isFirst = !crops.some(
      ({ crop }) =>
        crop.pond_id === pond.id && crop.started_on < board.crop.started_on,
    );
    return [cropView(board, pond, { ...now, isFirst })];
  });
  const isRunning = ({ state }: CropView) => state.stage !== "ended";
  return {
    ponds: ponds.map((pond) => ({
      pond,
      crop:
        views.find((view) => view.pond.id === pond.id && isRunning(view)) ??
        null,
    })),
    past: views
      .filter((view) => !isRunning(view))
      .sort((a, b) =>
        b.board.crop.ended_on!.localeCompare(a.board.crop.ended_on!),
      ),
  };
}
