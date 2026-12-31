"use client";

import { ArrowLeft, Delete, Minus, Plus, Settings2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { BasketDialog } from "@/components/fish/basket-dialog";
import { BoxesDialog, WeighSettings } from "@/components/fish/weigh-dialogs";
import { SheetGrid } from "@/components/fish/sheet-grid";
import { SyncBadge, SyncProblem } from "@/components/fish/sync-badge";
import { useWakeLock } from "@/components/manager/use-wake-lock";
import { Button } from "@/components/ui/button";
import { keepShell } from "@/lib/fish/shell";
import {
  basketsLeft,
  byTime,
  chosen,
  contentOf,
  fullness,
  goOnFrom,
  latestBox,
  neighbour,
  newBox,
  numberOf,
  resume,
  sheetsOf,
  targetForGrade,
  targetOf,
  usualCount,
  viewOf,
  weigh,
  weighedAt,
  type Kept,
  type Target,
} from "@/lib/fish/boxes";
import { oddWeight } from "@/lib/fish/checks";
import { LAST_LOT_KEY, SETTINGS_KEY, targetKey } from "@/lib/fish/keep";
import {
  formatKg,
  isWholeWeight,
  parseKg,
  pressKey,
  spokenKg,
  sumKg,
  type KeypadKey,
} from "@/lib/fish/kg";
import { changed, mergeBoxes } from "@/lib/fish/rearrange";
import { useLot, type LotState, type LotStore } from "@/lib/fish/store";
import type { Basket, Changes } from "@/lib/fish/types";
import { formatDate } from "@/lib/format";
import { dialogOpen } from "@/lib/open-dialog";
import { newRequestId } from "@/lib/request-id";
import { useStoredText } from "@/lib/stored";
import { cn } from "@/lib/utils";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * Weighing at the pond (FR-W02): a large keypad for one hand, and boxes that count on by
 * themselves. It works without a network, so everything it needs comes with the page.
 */
export function WeighScreen() {
  const wanted = useSearchParams().get("lot");
  const [last, setLast] = useStoredText(LAST_LOT_KEY);
  const id = [wanted, last].find((value) => value && UUID.test(value));
  useEffect(() => {
    if (id && id !== last) setLast(id);
  }, [id, last, setLast]);
  useEffect(() => keepShell(), []);

  if (!id) {
    return (
      <Message>
        Chưa chọn đợt cân nào. Hãy mở sổ cân cá, rồi chọn “Đợt cân mới”.
      </Message>
    );
  }
  return <Weighing key={id} id={id} />;
}

export function Message({ children }: { children: ReactNode }) {
  return (
    <main className="m-auto max-w-sm space-y-4 p-6 text-center">
      <p className="text-muted-foreground">{children}</p>
      <Button asChild>
        <Link href="/fish" prefetch={false}>
          Mở sổ cân cá
        </Link>
      </Button>
    </main>
  );
}

export type WeighOptions = { quick: boolean; speak: boolean };
const OPTIONS: WeighOptions = { quick: false, speak: false };

function parseTarget(text: string | null): Kept | null {
  try {
    const target = JSON.parse(text ?? "null") as Kept | null;
    return target && typeof target.position === "number" ? target : null;
  } catch {
    return null;
  }
}

function parseOptions(text: string | null): WeighOptions {
  try {
    return { ...OPTIONS, ...(JSON.parse(text ?? "{}") as object) };
  } catch {
    return OPTIONS;
  }
}

/** Only read when a key is pressed, never while drawing. */
const clock = () => Date.now();

function say(kg: number) {
  if (!("speechSynthesis" in window)) return;
  const words = new SpeechSynthesisUtterance(spokenKg(kg));
  words.lang = "vi-VN";
  words.rate = 1.15;
  // Only the latest weight matters when somebody types fast.
  speechSynthesis.cancel();
  speechSynthesis.speak(words);
}

type Action = { label: string; run: () => void };
/** What happened last, in one place that never moves. */
type Note = { text: string; warn?: boolean; action?: Action };

function Weighing({ id }: { id: string }) {
  const { state, store } = useLot(id);
  if (state.missing || (!state.loaded && state.problem)) {
    return <Message>{state.problem ?? "Không tìm thấy đợt cân này."}</Message>;
  }
  if (!state.loaded || !store) return <WeighSkeleton />;
  return <Board state={state} store={store} />;
}

function Board({ state, store }: { state: LotState; store: LotStore }) {
  const { lot, views, baskets } = state;
  const { id } = lot;
  const [storedTarget, setStoredTarget] = useStoredText(targetKey(id));
  const [storedOptions, setStoredOptions] = useStoredText(SETTINGS_KEY);
  const options = useMemo(() => parseOptions(storedOptions), [storedOptions]);
  /** The next box that is needed; taken once it has a basket. */
  const [spareId, setSpareId] = useState(newRequestId);
  if (state.boxes.some((known) => known.id === spareId)) {
    setSpareId(newRequestId());
  }
  /** This phone has chosen its box since it was taken out; before that it follows. */
  const [mine, setMine] = useState(false);
  const [typed, setTyped] = useState("");
  /** A weight that looked odd, asked about once. */
  const [asked, setAsked] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [editing, setEditing] = useState<Basket | null>(null);
  const [dialog, setDialog] = useState<"boxes" | "settings" | null>(null);
  useWakeLock();

  const target = useMemo(() => {
    const kept = parseTarget(storedTarget);
    return kept && mine
      ? goOnFrom(state, kept, spareId)
      : resume(state, kept, spareId);
  }, [storedTarget, mine, state, spareId]);
  /** After the change that it belongs to: it remembers where the latest basket is. */
  function aim({ id: boxId, position, grade, stay }: Target) {
    const latest = latestBox(store.getState().views)?.id;
    setStoredTarget(
      JSON.stringify({ id: boxId, position, grade, stay, latest }),
    );
    setMine(true);
  }
  useEffect(() => {
    const onReturn = () => {
      if (!document.hidden) setMine(false);
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, []);

  const box = viewOf(views, target);
  const number = numberOf(views, target);
  const content = contentOf(box);
  const previous = neighbour(views, target, -1);
  /**
   * The table of a box that has just been left stays in sight until the next weight is
   * typed: that is when both books are read out against each other.
   */
  const finished = !box && typed === "" ? previous : undefined;
  const sheets = sheetsOf((box ?? finished)?.baskets ?? []);
  const sheet = sheets.at(-1);
  const inOrder = baskets.filter((b) => !b.deleted_at).sort(byTime);
  const latest = inOrder.at(-1);
  const total = sumKg(views.map((view) => view.kg));
  const following = neighbour(views, target, 1);
  const grades = lot.pricing.mode === "grade" ? lot.pricing.grades : [];
  const kg = parseKg(typed);
  const locked = Boolean(lot.closed_at) || !state.canWrite;

  function save(text: string) {
    const weight = parseKg(text);
    if (weight === null || locked) return;
    const now = clock();
    const odd = oddWeight(weight, inOrder, now);
    if (odd && asked !== text) {
      setTyped(text);
      setAsked(text);
      setNote({ text: `${odd} Bấm Lưu lần nữa nếu đúng.`, warn: true });
      navigator.vibrate?.([60, 60, 60]);
      return;
    }
    const { changes, next, filled } = weigh(state, target, weight, {
      at: weighedAt(baskets, now),
      id: newRequestId(),
      nextId: newRequestId(),
    });
    store.apply(changes);
    aim(next);
    setTyped("");
    setAsked(null);
    navigator.vibrate?.(filled ? [40, 60, 120] : 25);
    if (options.speak) say(weight);
    const after = sumKg([content.kg, weight]);
    setNote(
      filled
        ? {
            text: `Hộp ${number} đủ ${content.count + 1} rổ, ${formatKg(after)} kg. Rổ sau vào hộp mới.`,
            action: { label: `Vẫn hộp ${number}`, run: () => stay(target) },
          }
        : { text: `Đã ghi ${formatKg(weight)} kg vào hộp ${number}.` },
    );
  }

  /** The box is not full yet, whatever the count says: go on with it. */
  function stay(at: Target) {
    aim({ ...at, stay: true });
    setNote({
      text: "Ghi tiếp hộp này. Khi đầy thật, bấm + để sang hộp mới.",
    });
  }

  function press(key: KeypadKey) {
    const next = pressKey(typed, key);
    setAsked(null);
    if (note?.warn) setNote(null);
    if (options.quick && key !== "back" && isWholeWeight(next)) {
      save(next);
      return;
    }
    setTyped(next);
    navigator.vibrate?.(8);
  }

  function undo() {
    if (!latest || locked) return;
    const from = state.boxes.find((b) => b.id === latest.box_id);
    const back = store.apply({
      baskets: [changed(latest, { deleted_at: clock() }, clock())],
    });
    if (from) {
      const rest = viewOf(store.getState().views, from);
      aim(rest ? chosen(lot, rest) : targetOf(from));
    }
    setNote({
      text: `Đã bỏ rổ ${formatKg(latest.kg)} kg vừa cân.`,
      action: {
        label: "Ghi lại",
        run: () => {
          store.apply(back);
          setNote({ text: `Đã ghi lại rổ ${formatKg(latest.kg)} kg.` });
        },
      },
    });
  }

  /** `at`: the box at hand, where it is no longer the one of this render. */
  function change(changes: Changes, text: string, at = target) {
    const back = store.apply(changes);
    // "Tách từ đây": the box at hand is the new one now.
    const cut = changes.baskets?.find((basket) => basket.id === latest?.id);
    const into =
      latest?.box_id === at.id && cut && changes.boxes?.[cut.box_id]
        ? viewOf(store.getState().views, { id: cut.box_id })
        : undefined;
    aim(into ? targetOf(into) : at);
    setNote({
      text,
      action: {
        label: "Hoàn tác",
        run: () => {
          store.apply(back);
          aim(at);
          setNote({ text: "Đã hoàn tác." });
        },
      },
    });
  }

  function goBack() {
    if (!previous) return;
    aim(chosen(lot, previous));
    setNote({
      text: `Đang ghi vào hộp ${previous.number}.`,
      // Started too early: its baskets belong to the box before, and the count goes down.
      ...(box && !following
        ? {
            action: {
              label: `Gộp hộp ${number} vào`,
              run: () =>
                change(
                  mergeBoxes(box, previous, Date.now()),
                  `Đã gộp vào hộp ${previous.number}.`,
                  targetOf(previous),
                ),
            },
          }
        : {}),
    });
  }

  function goOn() {
    if (following) {
      aim(chosen(lot, following));
      setNote({ text: `Đang ghi vào hộp ${following.number}.` });
    } else if (box) {
      aim(newBox(state, target.grade, newRequestId()));
      const counts = views.map((view) => view.baskets.length);
      const habit =
        lot.box_rule === "manual" ? usualCount([...counts, 0]) : null;
      setNote(
        habit
          ? {
              text: `Hộp nào cũng ${habit} rổ. Để máy tự sang hộp?`,
              action: {
                label: "Đồng ý",
                run: () => goOnAt(habit),
              },
            }
          : {
              text: `Sang hộp ${number + 1}. Hộp ${number} dừng ở ${formatKg(box.kg)} kg.`,
              action: { label: `Vẫn hộp ${number}`, run: () => stay(target) },
            },
      );
    }
  }

  /** What was tapped by hand after as many baskets every time happens by itself now. */
  function goOnAt(box_size: number) {
    store.apply({ lot: { box_rule: "baskets", box_size } });
    setNote({ text: `Từ giờ đủ ${box_size} rổ là tự sang hộp mới.` });
  }

  useKeys({ press, save: () => save(typed), undo });

  const fill = fullness(lot, content);
  const room = basketsLeft(lot, content);
  return (
    <main className="mx-auto flex h-dvh w-full max-w-5xl flex-col gap-2 overflow-hidden px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] select-none low:gap-1">
      <header className="flex h-11 shrink-0 items-center gap-1">
        <Button asChild variant="ghost" size="icon" className="-ml-2">
          <Link
            href={`/fish/${id}`}
            prefetch={false}
            aria-label="Xong, xem cả đợt"
          >
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <div className="min-w-0 flex-1 leading-tight">
          <h1 className="truncate text-sm font-semibold">
            {lot.buyer_name ?? "Đợt cân"} ·{" "}
            {formatDate(lot.lot_date).slice(0, 5)}
          </h1>
          <p className="truncate text-xs text-muted-foreground tabular-nums">
            {inOrder.length} rổ · {formatKg(total)} kg
          </p>
        </div>
        <SyncBadge state={state} />
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2"
          aria-label="Cài đặt khi cân"
          onClick={() => setDialog("settings")}
        >
          <Settings2 aria-hidden />
        </Button>
      </header>
      <SyncProblem state={state} store={store} />

      <div className="flex min-h-0 flex-1 flex-col gap-2 lg:grid lg:grid-cols-2 lg:gap-8 lg:pt-4 low:gap-1 short:grid short:grid-cols-2 short:gap-4">
        <div className="flex min-h-0 flex-1 flex-col gap-2 low:gap-1">
          <section
            aria-label="Hộp đang cân"
            className="flex shrink-0 items-center gap-3"
          >
            <Button
              variant="outline"
              size="icon"
              className="rounded-full"
              disabled={!previous}
              onClick={goBack}
              aria-label="Về hộp trước"
            >
              <Minus aria-hidden />
            </Button>
            <button
              type="button"
              onClick={() => setDialog("boxes")}
              aria-label={`Hộp ${number}. Chọn hộp khác`}
              className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Ring value={fill}>{number}</Ring>
            </button>
            <Button
              variant="outline"
              size="icon"
              className="rounded-full"
              disabled={!box && !following}
              onClick={goOn}
              aria-label={following ? "Tới hộp sau" : "Sang hộp mới"}
            >
              <Plus aria-hidden />
            </Button>
            <p className="min-w-0 flex-1 text-right leading-tight">
              <span className="block truncate text-lg font-semibold tabular-nums">
                {formatKg(content.kg)} kg
              </span>
              <span className="block truncate text-xs text-muted-foreground tabular-nums">
                {content.count} rổ
                {fill !== null && fill >= 1
                  ? " · đã đầy"
                  : room !== null
                    ? ` · còn ${lot.box_rule === "kg" ? "~" : ""}${room} rổ`
                    : lot.box_rule === "kg"
                      ? ` · đầy ở ${formatKg(lot.box_size)}`
                      : ""}
              </span>
            </p>
          </section>

          {grades.length > 1 ? (
            <div
              role="group"
              aria-label="Loại cá"
              className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto"
            >
              {grades.map((grade) => {
                const current = grade.id === target.grade;
                const own = targetForGrade(state, grade.id, spareId);
                return (
                  <button
                    key={grade.id}
                    type="button"
                    aria-pressed={current}
                    disabled={locked}
                    onClick={() =>
                      current
                        ? undefined
                        : aim(targetForGrade(state, grade.id, newRequestId()))
                    }
                    className="h-11 flex-1 rounded-xl border bg-card px-3 text-sm whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-accent-foreground"
                  >
                    {grade.name}{" "}
                    <span className="text-xs opacity-80">
                      hộp {current ? number : numberOf(views, own)}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          <section
            aria-label="Bảng 25 rổ"
            className="flex min-h-0 flex-1 flex-col justify-center gap-1"
          >
            {/* Always there, so that the table below never moves. */}
            <p
              className={cn(
                "h-4 shrink-0 truncate text-xs tabular-nums",
                finished ? "font-medium" : "text-muted-foreground",
              )}
            >
              {finished
                ? `Bảng của hộp ${finished.number}, vừa xong: ${finished.baskets.length} rổ, ${formatKg(finished.kg)} kg`
                : sheets.length > 1
                  ? `Tờ ${sheets.length}. Các tờ trước: ${sheets
                      .slice(0, -1)
                      .map((page) => formatKg(page.kg))
                      .join(" + ")}`
                  : null}
            </p>
            <SheetGrid
              sheet={sheet}
              latest={latest?.id}
              onPick={locked ? undefined : setEditing}
              className="max-h-80 min-h-0 flex-1"
              cellClassName="min-h-0 flex-1 basis-0"
            />
          </section>
        </div>

        <div className="flex shrink-0 flex-col justify-end gap-2 lg:justify-center low:gap-1">
          <div className="flex min-h-14 items-center gap-3 low:min-h-12">
            <p
              aria-live="off"
              className={cn(
                "min-w-24 shrink-0 text-4xl leading-none font-semibold tracking-tight tabular-nums",
                !typed && "text-muted-foreground/50",
              )}
            >
              {typed || "0"}
              <span className="ml-1 text-base font-normal text-muted-foreground">
                kg
              </span>
            </p>
            <div
              role="status"
              className={cn(
                "flex min-w-0 flex-1 items-center justify-end gap-2 text-right text-xs",
                note?.warn
                  ? "font-medium text-foreground"
                  : "text-muted-foreground",
              )}
            >
              <span className="line-clamp-3">
                {note?.text ??
                  (locked
                    ? lot.closed_at
                      ? "Đợt này đã chốt."
                      : "Chỉ quản lý ghi được."
                    : "Gõ số kg rồi bấm Lưu.")}
              </span>
              {note?.action ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-11 shrink-0"
                  onClick={note.action.run}
                >
                  {note.action.label}
                </Button>
              ) : null}
            </div>
          </div>

          <div className="grid touch-manipulation grid-cols-4 grid-rows-4 gap-2 [&>button]:h-[clamp(2.75rem,8.5dvh,4.5rem)] low:[&>button]:h-[max(2.75rem,7.5dvh)] short:[&>button]:h-[min(2.75rem,12dvh)]">
            {(["7", "8", "9"] as const).map((key) => (
              <Key key={key} label={key} onPress={() => press(key)} />
            ))}
            <Key label="Xóa số" onPress={() => press("back")} quiet>
              <Delete aria-hidden className="size-6" />
            </Key>
            {(["4", "5", "6"] as const).map((key) => (
              <Key key={key} label={key} onPress={() => press(key)} />
            ))}
            <Key
              label="Bỏ rổ vừa cân"
              onPress={undo}
              disabled={!latest || locked}
              quiet
            >
              <Undo2 aria-hidden className="size-6" />
            </Key>
            {(["1", "2", "3"] as const).map((key) => (
              <Key key={key} label={key} onPress={() => press(key)} />
            ))}
            <button
              type="button"
              disabled={kg === null || locked}
              onClick={() => save(typed)}
              className={cn(
                "row-span-2 h-auto! rounded-2xl text-lg font-semibold tabular-nums shadow-xs transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-40",
                asked
                  ? "bg-status-warning text-black"
                  : "bg-primary text-primary-foreground active:bg-primary/80",
              )}
            >
              {asked ? "Vẫn lưu" : "Lưu"}
              <span className="block text-2xl leading-tight">
                {kg === null ? "" : formatKg(kg)}
              </span>
            </button>
            <Key label="0" onPress={() => press("0")} className="col-span-2" />
            <Key label="," onPress={() => press(",")} />
          </div>
        </div>
      </div>

      {editing ? (
        <BasketDialog
          basket={editing}
          views={views}
          onChange={change}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {dialog === "boxes" ? (
        <BoxesDialog
          views={views}
          grades={grades}
          current={target.id}
          onPick={(picked) => {
            aim(chosen(lot, picked));
            setNote({ text: `Đang ghi vào hộp ${picked.number}.` });
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "settings" ? (
        <WeighSettings
          lot={lot}
          views={views}
          options={options}
          locked={locked}
          onLot={(patch) => store.apply({ lot: patch })}
          onOptions={(next) => setStoredOptions(JSON.stringify(next))}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </main>
  );
}

/** Digits, comma, Enter and Backspace of a real keyboard. */
function useKeys(on: {
  press: (key: KeypadKey) => void;
  save: () => void;
  undo: () => void;
}) {
  const handle = useEffectEvent((event: KeyboardEvent) => {
    if (dialogOpen() || event.altKey) return;
    if ((event.ctrlKey || event.metaKey) && event.key === "z") on.undo();
    else if (event.ctrlKey || event.metaKey) return;
    else if (/^\d$/.test(event.key)) on.press(event.key as KeypadKey);
    else if (event.key === "," || event.key === ".") on.press(",");
    else if (event.key === "Backspace") on.press("back");
    else if (event.key === "Enter") on.save();
    else return;
    event.preventDefault();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => handle(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);
}

function Key({
  label,
  onPress,
  quiet = false,
  disabled,
  className,
  children,
}: {
  label: string;
  onPress: () => void;
  quiet?: boolean;
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={children ? label : undefined}
      disabled={disabled}
      onClick={onPress}
      className={cn(
        "flex items-center justify-center rounded-2xl border text-2xl font-medium tabular-nums transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:bg-accent disabled:opacity-40",
        quiet ? "bg-secondary text-secondary-foreground" : "bg-card shadow-xs",
        className,
      )}
    >
      {children ?? label}
    </button>
  );
}

const RADIUS = 27;
const AROUND = 2 * Math.PI * RADIUS;

/** The number of the box; the ring around it closes as the box fills up. */
function Ring({
  value,
  children,
}: {
  /** 1 is full; null when nobody set a limit. */
  value: number | null;
  children: ReactNode;
}) {
  const part = Math.min(1, value ?? 0);
  return (
    <span className="relative flex size-15 items-center justify-center text-2xl font-semibold tabular-nums low:size-11 low:text-xl">
      <svg
        viewBox="0 0 60 60"
        aria-hidden
        className="absolute inset-0 size-full -rotate-90"
      >
        <circle
          cx="30"
          cy="30"
          r={RADIUS}
          fill="none"
          strokeWidth="5"
          className="stroke-muted"
        />
        <circle
          cx="30"
          cy="30"
          r={RADIUS}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={AROUND}
          strokeDashoffset={AROUND * (1 - part)}
          className={cn("stroke-primary", part === 0 && "opacity-0")}
        />
      </svg>
      {children}
    </span>
  );
}

/** The frame of the screen, also while the page is opened. */
export function WeighSkeleton() {
  return (
    <main
      role="status"
      className="mx-auto flex h-dvh w-full max-w-5xl flex-col gap-3 p-3"
    >
      <span className="sr-only">Đang mở sổ cân...</span>
      <div className="h-11 rounded-lg bg-muted/60" />
      <div className="h-15 rounded-lg bg-muted/60 low:h-11" />
      <div className="min-h-0 flex-1 rounded-lg bg-muted/40" />
      <div className="h-[45dvh] rounded-lg bg-muted/60" />
    </main>
  );
}
