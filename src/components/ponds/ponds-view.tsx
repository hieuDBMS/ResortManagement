"use client";

import { ChevronRight, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { FormState } from "@/app/(manager)/finance/actions";
import { removePond, reusePond } from "@/app/(manager)/fish/ponds/actions";
import { Notice, RowActions } from "@/components/finance/record-sheet";
import { ResultText } from "@/components/finance/result";
import { DataTable } from "@/components/manager/data-table";
import { NavLink, NavPending } from "@/components/manager/nav-link";
import { StatusBadge } from "@/components/manager/status-badge";
import { useNewParam } from "@/components/manager/use-new-param";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { StageBadge } from "@/components/ponds/crop-view";
import {
  Figures,
  taskParam,
  TaskList,
  type Figure,
} from "@/components/ponds/parts";
import {
  AskDialog,
  PondForm,
  StartForm,
  type Question,
} from "@/components/ponds/pond-forms";
import { Button } from "@/components/ui/button";
import { formatKg } from "@/lib/fish/kg";
import { formatDate, formatVND } from "@/lib/format";
import { fcrLevel } from "@/lib/ponds/crop";
import { daysFrom } from "@/lib/ponds/growth";
import { gramsText } from "@/lib/ponds/log";
import type { Pond } from "@/lib/ponds/types";
import type { CropView } from "@/lib/ponds/view";
import { formatReading, levelOf } from "@/lib/ponds/water";

const noLoad = () => {};
/** Of each pond in the list; the others are on its own screen. */
const TASKS = 3;

type Open =
  | { what: "pond"; pond?: Pond }
  | { what: "start"; pond: Pond }
  | { what: "ask"; question: Question };

export type PondCard = { pond: Pond; crop: CropView | null };

/** Every pond with what it needs today, and the crops of before beside each other (FR-N08, FR-N10). */
export function PondsView({
  ponds,
  past,
  today,
  canWrite,
}: {
  ponds: PondCard[];
  /** Crops that have ended, the latest first. */
  past: CropView[];
  today: string;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Open | null>(null);
  const [notice, setNotice] = useState<string>();
  const close = () => setOpen(null);
  function done(state: FormState) {
    close();
    setNotice(state.message);
  }
  const add = () => setOpen({ what: "pond" });
  useNewParam(() => canWrite && add(), noLoad);

  const used = ponds.filter(({ pond }) => pond.is_active);
  const unused = ponds.filter(({ pond }) => !pond.is_active);
  const growing = used.flatMap(({ crop }) =>
    crop?.state.stage === "growing" ? [crop] : [],
  );
  const running = used.filter(({ crop }) => crop);

  return (
    <div className="space-y-4">
      <Notice message={notice} />
      {running.length > 0 ? (
        <section
          data-surface="feature"
          aria-label="Tất cả các ao"
          className="panel p-4 sm:p-5"
        >
          <Figures
            className="sm:grid-cols-4"
            figures={totalsOf(growing, running.length, used, today)}
          />
        </section>
      ) : null}

      {used.length === 0 ? (
        <section className="flex flex-col items-center gap-4 panel px-6 py-12 text-center">
          <div className="max-w-md space-y-1.5">
            <h2 className="font-semibold">Chưa có ao nào</h2>
            <p className="text-sm text-pretty text-muted-foreground">
              Thêm ao với diện tích và mức phèn. App tính lượng vôi, thức ăn mỗi
              ngày và nhắc việc cho từng ao.
            </p>
          </div>
          {canWrite ? (
            <Button size="lg" onClick={add}>
              <Plus aria-hidden />
              Thêm ao đầu tiên
            </Button>
          ) : null}
        </section>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {used.map(({ pond, crop }) => (
            <PondTile
              key={pond.id}
              pond={pond}
              crop={crop}
              canWrite={canWrite}
              onStart={() => setOpen({ what: "start", pond })}
              onEdit={() => setOpen({ what: "pond", pond })}
              onRemove={() =>
                setOpen({
                  what: "ask",
                  question: {
                    title: `Xóa ${pond.name}?`,
                    text: "Ao chưa có vụ nào thì xóa hẳn. Ao đã nuôi thì chỉ ngưng dùng, các vụ cũ vẫn xem được.",
                    yes: "Xóa ao",
                    destructive: true,
                    run: () => removePond(pond.id),
                  },
                })
              }
            />
          ))}
          {canWrite ? (
            <button
              type="button"
              onClick={add}
              className="flex min-h-14 pressable items-center justify-center gap-2 rounded-2xl border border-dashed border-foreground/25 text-sm font-medium text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus aria-hidden className="size-4" />
              Thêm ao
            </button>
          ) : null}
        </div>
      )}

      {past.length > 0 ? <PastCrops crops={past} /> : null}

      {unused.length > 0 ? (
        <section className="space-y-2">
          <h2 className="px-1 text-sm font-medium text-muted-foreground">
            Ao ngưng dùng
          </h2>
          <ul className="divide-y divide-border/60 panel px-4">
            {unused.map(({ pond }) => (
              <li
                key={pond.id}
                className="flex min-h-13 items-center justify-between gap-3 text-sm"
              >
                <span>
                  {pond.name}{" "}
                  <span className="text-muted-foreground">
                    {formatKg(pond.area_m2)} m²
                  </span>
                </span>
                {canWrite ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setOpen({
                        what: "ask",
                        question: {
                          title: `Dùng lại ${pond.name}?`,
                          text: "Ao hiện lại trong danh sách để bắt đầu vụ mới.",
                          yes: "Dùng lại",
                          run: () => reusePond(pond.id),
                        },
                      })
                    }
                  >
                    Dùng lại
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {open?.what === "pond" ? (
        <PondForm pond={open.pond} onClose={close} onDone={done} />
      ) : null}
      {open?.what === "start" ? (
        <StartForm
          pond={open.pond}
          today={today}
          onClose={close}
          onDone={(state) => {
            done(state);
            // On to its first job.
            if (state.id) router.push(`/fish/ponds/${state.id}`);
          }}
        />
      ) : null}
      {open?.what === "ask" ? (
        <AskDialog question={open.question} onClose={close} onDone={done} />
      ) : null}
    </div>
  );
}

function totalsOf(
  growing: CropView[],
  running: number,
  used: PondCard[],
  today: string,
): Figure[] {
  const sum = (of: (crop: CropView) => number) =>
    growing.reduce((total, crop) => total + of(crop), 0);
  const fed = sum(({ state }) => state.feed.today);
  const tasks = used.reduce(
    (total, { crop }) => total + (crop?.tasks.length ?? 0),
    0,
  );
  const days = growing.flatMap(({ outlook }) => outlook?.sellOn ?? []).sort();
  const next = days.at(0);
  const ready = days.filter((day) => day <= today).length;
  return [
    {
      label: "Cá trong ao",
      value: `${formatKg(Math.round(sum(({ state }) => state.kg)))} kg`,
      hint: `${running}/${used.length} ao đang làm`,
    },
    {
      label: "Cho ăn hôm nay",
      value: `${formatKg(
        Math.round(sum(({ state }) => state.feed.advice?.kg ?? 0) * 10) / 10,
      )} kg`,
      hint: `đã cho ${formatKg(Math.round(fed * 10) / 10)} kg`,
    },
    {
      label: "Việc cần làm",
      value: String(tasks),
      hint: "ở tất cả các ao",
    },
    {
      label: "Bán sớm nhất",
      value:
        ready > 0 ? "Được rồi" : next ? `${daysFrom(today, next)} ngày` : "—",
      hint:
        ready > 0
          ? `${ready} ao đủ cỡ`
          : next
            ? `khoảng ${formatDate(next)}`
            : "chưa thả cá",
    },
  ];
}

const hrefOf = ({ board }: CropView) => `/fish/ponds/${board.crop.id}`;

function PondTile({
  pond,
  crop,
  canWrite,
  onStart,
  onEdit,
  onRemove,
}: PondCard & {
  canWrite: boolean;
  onStart: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const facts = `${formatKg(pond.area_m2)} m², sâu ${formatKg(pond.depth_m)} m · ${
    pond.acid === "heavy" ? "phèn nặng" : "ít phèn"
  }`;
  return (
    <section
      aria-label={pond.name}
      className="flex min-w-0 flex-col gap-3 panel p-4 sm:p-5"
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="text-lg font-semibold">
              {crop ? (
                <NavLink
                  href={hrefOf(crop)}
                  className="rounded-md outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {pond.name}
                </NavLink>
              ) : (
                pond.name
              )}
            </h2>
            {crop ? (
              <StageBadge stage={crop.state.stage} />
            ) : (
              <StatusBadge label="Ao trống" tone="neutral" />
            )}
          </div>
          <p className="text-sm text-muted-foreground">{facts}</p>
        </div>
        {canWrite ? (
          <RowActions
            label={pond.name}
            actions={[
              { label: "Sửa ao", onSelect: onEdit },
              ...(crop
                ? []
                : [{ label: "Xóa ao", destructive: true, onSelect: onRemove }]),
            ]}
          />
        ) : null}
      </header>

      {crop ? (
        <>
          <Glance crop={crop} />
          {crop.tasks.length > 0 ? (
            <div className="border-t pt-1">
              <TaskList
                short
                tasks={crop.tasks.slice(0, TASKS)}
                hrefOf={
                  canWrite
                    ? (task) => `${hrefOf(crop)}?new=${taskParam(task)}`
                    : undefined
                }
              />
            </div>
          ) : (
            <p className="border-t pt-3 text-sm text-muted-foreground">
              Xong việc hôm nay.
            </p>
          )}
          <Button asChild variant="outline" className="mt-auto w-full">
            <NavLink href={hrefOf(crop)}>
              {crop.tasks.length > TASKS
                ? `Mở ao, còn ${crop.tasks.length - TASKS} việc nữa`
                : "Mở ao"}
              <ChevronRight aria-hidden />
              <NavPending />
            </NavLink>
          </Button>
        </>
      ) : (
        <>
          {pond.note ? (
            <p className="text-sm text-muted-foreground">{pond.note}</p>
          ) : null}
          {canWrite ? (
            <Button
              variant="outline"
              className="mt-auto w-full"
              onClick={onStart}
            >
              Bắt đầu vụ mới
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}

/** Four small figures: enough to see which pond wants a closer look. */
function Glance({
  crop: { board, state, preparation, outlook },
}: {
  crop: CropView;
}) {
  const ph = board.latest.ph;
  const phFact = {
    label: "pH",
    value: ph ? formatReading(ph.value) : "chưa đo",
    status: ph ? levelOf("ph", ph.value) : null,
  };
  const facts: {
    label: string;
    value: string;
    status?: typeof phFact.status;
  }[] = preparation
    ? [
        {
          label: "Cải tạo",
          value: `${preparation.steps.filter(({ done }) => done).length}/${preparation.steps.length} việc`,
        },
        phFact,
      ]
    : [
        { label: "Ngày nuôi", value: String(state.day) },
        {
          label: "Cỡ cá",
          value: state.grams === null ? "—" : gramsText(state.grams),
        },
        { label: "Trong ao", value: `${formatKg(Math.round(state.kg))} kg` },
        phFact,
      ];
  return (
    <div className="space-y-2">
      <dl className="grid grid-cols-4 gap-3 tiny:grid-cols-2">
        {facts.map(({ label, value, status }) => (
          <div key={label} className="min-w-0">
            <dt className="truncate text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums">
              {value}
              {status && status.tone !== "good" ? (
                <span className="block text-xs font-normal text-muted-foreground">
                  {status.label.toLowerCase()}
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      {outlook?.sellOn ? (
        <p className="text-xs text-pretty text-muted-foreground">
          {outlook.target
            ? `Đạt cỡ bán khoảng ${formatDate(outlook.target.day)}, còn ${outlook.target.days} ngày.`
            : "Đã đủ cỡ bán."}
          {state.withdrawal?.until === outlook.sellOn
            ? ` Ngưng thuốc nên chờ tới ${formatDate(outlook.sellOn)}.`
            : ""}
        </p>
      ) : null}
    </div>
  );
}

/** Beside each other, so that the next crop is planned from what the last ones came to. */
function PastCrops({ crops }: { crops: CropView[] }) {
  const { visible, more } = useRowLimit(crops);
  return (
    <section aria-labelledby="past-title" className="space-y-2">
      <h2 id="past-title" className="px-1 font-semibold">
        Các vụ đã xong
      </h2>
      <DataTable<CropView>
        rows={visible}
        rowKey={({ board }) => board.crop.id}
        columns={[
          {
            key: "crop",
            header: "Vụ nuôi",
            phone: "title",
            cell: (crop) => (
              <NavLink
                href={hrefOf(crop)}
                className="group -my-2 flex flex-col justify-center rounded-md py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:min-h-11"
              >
                <span className="font-medium group-hover:underline">
                  {crop.pond.name}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatDate(
                    crop.board.crop.stocked_on ?? crop.board.crop.started_on,
                  )}
                  –{formatDate(crop.board.crop.ended_on!)}
                </span>
              </NavLink>
            ),
          },
          {
            key: "days",
            header: "Số ngày",
            align: "right",
            phone: "meta",
            cell: ({ state }) => (
              <span>
                {state.day}
                <span className="hidden stacked:inline"> ngày</span>
              </span>
            ),
          },
          {
            key: "kg",
            header: "Đã bán",
            align: "right",
            phone: "meta",
            cell: ({ state }) => `${formatKg(Math.round(state.sold.kg))} kg`,
          },
          {
            key: "fcr",
            header: "Thức ăn/kg cá",
            align: "right",
            phone: "meta",
            cell: ({ state: { fcr } }) =>
              fcr === null ? (
                "—"
              ) : (
                <span title={fcrLevel(fcr).label}>
                  <span className="hidden stacked:inline">FCR </span>
                  {formatKg(Math.round(fcr * 100) / 100)}
                </span>
              ),
          },
          {
            key: "cost",
            header: "Giá thành 1 kg",
            align: "right",
            phone: "meta",
            cell: ({ state: { cost } }) =>
              cost.perKg === null ? "—" : `${formatVND(cost.perKg)}/kg`,
          },
          {
            key: "result",
            header: "Kết quả",
            align: "right",
            phone: "value",
            cell: ({ state }) => <ResultText net={state.result} />,
          },
        ]}
      />
      {more}
    </section>
  );
}
