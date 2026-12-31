"use client";

import { ArrowLeft, Ellipsis, Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { FormState } from "@/app/(manager)/finance/actions";
import {
  deleteCrop,
  deleteEntry,
  reopenCrop,
} from "@/app/(manager)/fish/ponds/actions";
import { Notice, RowActions } from "@/components/finance/record-sheet";
import { NavLink } from "@/components/manager/nav-link";
import { StatusBadge } from "@/components/manager/status-badge";
import { useOnceParam } from "@/components/manager/use-new-param";
import {
  CostCard,
  LessonsCard,
  PreparationCard,
  SaleCard,
} from "@/components/ponds/crop-cards";
import {
  EntrySheet,
  type EntryContext,
  type EntryRequest,
} from "@/components/ponds/entry-sheet";
import { FishCard } from "@/components/ponds/fish-card";
import { LogCard } from "@/components/ponds/log-card";
import {
  Figures,
  KIND_ICONS,
  PondPanel,
  TaskList,
  type Figure,
} from "@/components/ponds/parts";
import {
  AskDialog,
  EndForm,
  PondForm,
  StockingForm,
  type Question,
} from "@/components/ponds/pond-forms";
import { WaterCard } from "@/components/ponds/water-card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Tone } from "@/lib/domain";
import { resultText } from "@/lib/finance/result";
import { formatKg } from "@/lib/fish/kg";
import { formatDate } from "@/lib/format";
import { fcrLevel, STAGE_NAMES, type Stage } from "@/lib/ponds/crop";
import { daysFrom } from "@/lib/ponds/growth";
import { entryLine, gramsText, KIND_NAMES } from "@/lib/ponds/log";
import type { Entry, EntryKind, LotSale } from "@/lib/ponds/types";
import type { CropView } from "@/lib/ponds/view";
import { cn } from "@/lib/utils";

const STAGE_TONE: Record<Stage, Tone> = {
  preparing: "info",
  growing: "good",
  ended: "neutral",
};

export const StageBadge = ({ stage }: { stage: Stage }) => (
  <StatusBadge label={STAGE_NAMES[stage]} tone={STAGE_TONE[stage]} />
);

/** What is written down every day has a button of its own, the rest is behind "Khác". */
const QUICK: Record<"preparing" | "growing", EntryKind[]> = {
  preparing: ["prepare", "water", "cost"],
  growing: ["feed", "water", "treatment", "sample", "loss"],
};
const ALSO: Record<"preparing" | "growing", EntryKind[]> = {
  preparing: ["treatment", "rain", "note"],
  growing: ["medicine", "rain", "harvest", "cost", "note", "prepare"],
};

const SALE_DAYS = 45;

type Open =
  | { what: "entry"; request: EntryRequest }
  | { what: "stocking" | "end" | "pond" }
  | { what: "ask"; question: Question };

/** "treatment.lime-water": what a link from the list of ponds or the overview asks for. */
function openFor(param: string): Open | null {
  const [kind, step] = param.split(".");
  if (kind === "stock") return { what: "stocking" };
  return kind in KIND_NAMES
    ? { what: "entry", request: { kind: kind as EntryKind, step } }
    : null;
}

/** One crop (FR-N02 to FR-N10): what it needs today, its water, its fish, and its log. */
export function CropScreen({
  view,
  entries,
  lots,
  freeLots,
  isFirst,
  today,
  canWrite,
}: {
  view: CropView;
  entries: Entry[];
  /** All lots of the weighing book. */
  lots: LotSale[];
  /** Those that belong to no crop yet, or to this one. */
  freeLots: LotSale[];
  isFirst: boolean;
  today: string;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Open | null>(null);
  const [notice, setNotice] = useState<string>();
  const { board, pond, state, tasks, preparation, outlook } = view;
  const { crop } = board;
  const { stage } = state;
  const running = stage !== "ended";
  const writes = canWrite && running;
  const until = crop.ended_on ?? today;

  useOnceParam("new", (param) => writes && setOpen(openFor(param)));

  const record = (kind: EntryKind, step?: string) =>
    setOpen({ what: "entry", request: { kind, step } });
  const ask = (question: Question) => setOpen({ what: "ask", question });
  const close = () => setOpen(null);
  function done(state: FormState) {
    close();
    setNotice(state.message);
  }

  const { cost, sales, withdrawal } = state;
  const hasMoney = cost.total > 0 || cost.unpriced > 0 || sales.length > 0;
  // What to do before a sale is said while one comes near.
  const isNear =
    outlook !== null &&
    (outlook.reached ||
      withdrawal !== null ||
      (outlook.target !== null && outlook.target.days <= SALE_DAYS));
  const hasAside = hasMoney || crop.ended_on !== null || isNear;

  const context: EntryContext = {
    crop,
    pond,
    isFirst,
    entries,
    lots: freeLots,
    today,
    feed: state.feed,
    grams: state.grams,
    withdrawal: state.withdrawal,
  };

  const facts = [
    crop.species,
    crop.stocked_on
      ? `thả ${formatDate(crop.stocked_on)}`
      : `bắt đầu ${formatDate(crop.started_on)}`,
    crop.stocked_count &&
      `${formatKg(crop.stocked_count)} con, ${formatKg(Math.round(state.density * 10) / 10)} con/m²`,
  ].filter(Boolean);

  function reopen() {
    ask({
      title: "Mở lại vụ này?",
      text: "Nhật ký sửa được trở lại. Ao phải không có vụ nào khác đang nuôi.",
      yes: "Mở lại vụ",
      run: () => {
        const form = new FormData();
        form.set("id", crop.id);
        form.set("updated_at", crop.updated_at);
        return reopenCrop(form);
      },
    });
  }

  return (
    <div className="space-y-4">
      <NavLink
        href="/fish/ponds"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground pointer-coarse:min-h-11"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Nuôi cá
      </NavLink>

      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="font-display text-2xl font-semibold tracking-tight">
              {pond.name}
            </h1>
            <StageBadge stage={stage} />
          </div>
          <p className="text-sm text-pretty text-muted-foreground">
            {facts.join(" · ")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button asChild variant="outline" className="max-sm:hidden">
            <NavLink href={`/fish/ponds/${crop.id}/print`}>
              <Printer aria-hidden />
              Sổ nhật ký
            </NavLink>
          </Button>
          <RowActions
            label={`vụ ở ${pond.name}`}
            actions={[
              {
                label: "Xem, in sổ nhật ký",
                onSelect: () => router.push(`/fish/ponds/${crop.id}/print`),
              },
              ...(writes
                ? [
                    {
                      label: crop.stocked_on
                        ? "Cá giống và kế hoạch"
                        : "Thả cá giống",
                      onSelect: () => setOpen({ what: "stocking" }),
                    },
                    {
                      label: "Sửa ao",
                      onSelect: () => setOpen({ what: "pond" }),
                    },
                    {
                      label: "Kết thúc vụ",
                      onSelect: () => setOpen({ what: "end" }),
                    },
                  ]
                : []),
              ...(canWrite && !running
                ? [{ label: "Mở lại vụ", onSelect: reopen }]
                : []),
              ...(canWrite
                ? [
                    {
                      label: "Xóa vụ này",
                      destructive: true,
                      onSelect: () =>
                        ask({
                          title: `Xóa vụ nuôi ở ${pond.name}?`,
                          text: "Cả nhật ký của vụ cũng bị xóa và không lấy lại được. Tiền trong sổ thu chi không đổi.",
                          yes: "Xóa vụ",
                          destructive: true,
                          run: async () => {
                            const state = await deleteCrop(crop.id);
                            if (state.ok) router.push("/fish/ponds");
                            return state;
                          },
                        }),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      </header>

      <Notice message={notice} />

      {stage === "preparing" ? null : (
        <div className="panel p-4 sm:p-5">
          <Figures figures={figuresOf(view, today)} />
        </div>
      )}

      {writes ? (
        <QuickButtons stage={stage as keyof typeof QUICK} onPick={record} />
      ) : null}

      {running ? (
        <PondPanel id="tasks-title" title="Việc hôm nay">
          {tasks.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {view.advice.length > 0
                ? "Xong việc hôm nay. Sáng mai đo lại nước."
                : "Xong việc hôm nay. Nước và cá đều ổn."}
            </p>
          ) : (
            <TaskList
              tasks={tasks}
              onOpen={
                writes
                  ? ({ opens, step }) =>
                      opens === "stock"
                        ? setOpen({ what: "stocking" })
                        : record(opens, step)
                  : undefined
              }
            />
          )}
        </PondPanel>
      ) : null}

      <div
        className={cn(
          "grid items-start gap-4",
          hasAside && "lg:grid-cols-[minmax(0,1fr)_22rem]",
        )}
      >
        <div className="min-w-0 space-y-4">
          {preparation ? (
            <PreparationCard
              preparation={preparation}
              onStep={writes ? (step) => record("prepare", step) : undefined}
              onStock={writes ? () => setOpen({ what: "stocking" }) : undefined}
            />
          ) : null}
          {running || board.water.length > 0 ? (
            <WaterCard
              view={view}
              until={until}
              onRead={writes ? () => record("water") : undefined}
            />
          ) : null}
          {stage === "preparing" ? null : (
            <FishCard
              view={view}
              until={until}
              onSample={writes ? () => record("sample") : undefined}
            />
          )}
        </div>
        <div className="min-w-0 space-y-4 empty:hidden">
          {hasMoney ? <CostCard view={view} /> : null}
          {crop.ended_on ? (
            <LessonsCard
              lessons={crop.lessons}
              endedOn={crop.ended_on}
              onEdit={canWrite ? () => setOpen({ what: "end" }) : undefined}
            />
          ) : isNear ? (
            <SaleCard
              view={view}
              onSell={writes ? () => record("harvest") : undefined}
            />
          ) : null}
        </div>
      </div>

      <LogCard
        crop={crop}
        entries={entries}
        lots={lots}
        today={today}
        onEdit={
          writes
            ? (entry) =>
                setOpen({
                  what: "entry",
                  request: { kind: entry.kind, entry },
                })
            : undefined
        }
        onDelete={
          writes
            ? (entry) =>
                ask({
                  title: "Xóa dòng nhật ký này?",
                  text: `${entryLine(entry, lots).title}, ngày ${formatDate(entry.day)}. Xóa rồi không lấy lại được.`,
                  yes: "Xóa",
                  destructive: true,
                  run: () => deleteEntry(entry.id),
                })
            : undefined
        }
      />

      {open?.what === "entry" ? (
        <EntrySheet
          request={open.request}
          context={context}
          onClose={close}
          onDone={done}
        />
      ) : null}
      {open?.what === "stocking" ? (
        <StockingForm
          crop={crop}
          pond={pond}
          today={today}
          onClose={close}
          onDone={done}
        />
      ) : null}
      {open?.what === "end" ? (
        <EndForm
          crop={crop}
          pond={pond}
          today={today}
          unsold={state.sales.length === 0}
          onClose={close}
          onDone={done}
        />
      ) : null}
      {open?.what === "pond" ? (
        <PondForm pond={pond} onClose={close} onDone={done} />
      ) : null}
      {open?.what === "ask" ? (
        <AskDialog question={open.question} onClose={close} onDone={done} />
      ) : null}
    </div>
  );
}

function figuresOf({ board, state }: CropView, today: string): Figure[] {
  const { crop } = board;
  const { day, grams, weighed, kg, alive, fcr, feed, sold } = state;
  const ate = `${formatKg(Math.round(feed.kg))} kg thức ăn`;
  const eaten: Figure = {
    label: "Thức ăn cho 1 kg cá",
    value: fcr === null ? "—" : `${formatKg(Math.round(fcr * 100) / 100)} kg`,
    hint: feed.kg > 0 ? `${ate}, cân mẫu để biết` : "Chưa ghi cho ăn",
    status: fcr === null ? undefined : fcrLevel(fcr),
  };
  if (state.stage === "ended") {
    return [
      {
        label: "Thời gian nuôi",
        value: `${day} ngày`,
        hint: `kết thúc ${formatDate(crop.ended_on!)}`,
      },
      {
        label: "Đã bán",
        value: `${formatKg(Math.round(sold.kg))} kg`,
        hint: `${state.sales.length} lần bán`,
      },
      eaten,
      {
        label: "Kết quả",
        value: resultText(state.result),
        hint: sold.unpriced > 0 ? "còn lần bán chưa có giá" : ate,
      },
    ];
  }
  const since = weighed ? daysFrom(weighed.day, today) : null;
  return [
    {
      label: "Ngày nuôi",
      value: String(day),
      hint: `${state.dead > 0 ? `chết ${formatKg(state.dead)} con` : "chưa thấy cá chết"}`,
    },
    {
      label: "Cỡ cá",
      value: grams === null ? "—" : gramsText(grams),
      hint:
        since === null
          ? "ước tính, chưa cân mẫu"
          : since === 0
            ? "cân hôm nay"
            : `cân ${since} ngày trước`,
    },
    {
      label: "Trong ao",
      value: `${formatKg(Math.round(kg))} kg`,
      hint: `khoảng ${formatKg(alive)} con`,
    },
    eaten,
  ];
}

function QuickButtons({
  stage,
  onPick,
}: {
  stage: keyof typeof QUICK;
  onPick: (kind: EntryKind) => void;
}) {
  const tile =
    "flex min-h-19 pressable flex-col items-center justify-center gap-1.5 rounded-2xl border bg-card px-1 py-2.5 text-center text-xs leading-tight font-medium shadow-xs outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-5 [&_svg]:text-primary";
  return (
    <div
      role="group"
      aria-label="Ghi nhật ký"
      className={
        stage === "growing"
          ? "grid grid-cols-3 gap-2 sm:grid-cols-6"
          : "grid grid-cols-2 gap-2 sm:grid-cols-4"
      }
    >
      {QUICK[stage].map((kind) => {
        const Icon = KIND_ICONS[kind];
        return (
          <button
            key={kind}
            type="button"
            className={tile}
            onClick={() => onPick(kind)}
          >
            <Icon aria-hidden />
            {KIND_NAMES[kind]}
          </button>
        );
      })}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger className={tile}>
          <Ellipsis aria-hidden />
          Khác
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {ALSO[stage].map((kind) => (
            <DropdownMenuItem key={kind} onSelect={() => onPick(kind)}>
              {KIND_NAMES[kind]}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
