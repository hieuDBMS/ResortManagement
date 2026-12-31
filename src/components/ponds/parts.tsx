import {
  ChevronRight,
  CloudRain,
  Droplets,
  Fish,
  FishOff,
  FlaskConical,
  HandCoins,
  NotebookPen,
  Pill,
  Receipt,
  Scale,
  Shovel,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { NavLink } from "@/components/manager/nav-link";
import { StatusBadge } from "@/components/manager/status-badge";
import type { Labelled } from "@/lib/domain";
import type { Task } from "@/lib/ponds/tasks";
import type { EntryKind } from "@/lib/ponds/types";
import { cn } from "@/lib/utils";

/** Small parts of the screens of the ponds. */

export const KIND_ICONS: Record<EntryKind | "stock", LucideIcon> = {
  prepare: Shovel,
  feed: Wheat,
  medicine: Pill,
  treatment: FlaskConical,
  water: Droplets,
  loss: FishOff,
  sample: Scale,
  rain: CloudRain,
  harvest: HandCoins,
  cost: Receipt,
  note: NotebookPen,
  stock: Fish,
};

export function KindIcon({
  kind,
  className,
}: {
  kind: EntryKind | "stock";
  className?: string;
}) {
  const Icon = KIND_ICONS[kind];
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary [&_svg]:size-4.5",
        className,
      )}
    >
      <Icon />
    </span>
  );
}

export function PondPanel({
  id,
  title,
  aside,
  className,
  children,
}: {
  /** Of the heading, which names the section. */
  id: string;
  title: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn("min-w-0 panel p-4 sm:p-5", className)}
    >
      <header className="mb-3 flex min-h-8 items-center justify-between gap-3">
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

export type Figure = {
  label: string;
  value: string;
  hint?: string;
  status?: Labelled;
};

/** The figures that say how a crop goes: two in a row on a phone, four on a wide screen. */
export const Figures = ({
  figures,
  className,
}: {
  figures: Figure[];
  className?: string;
}) => (
  <dl
    className={cn("grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4", className)}
  >
    {figures.map(({ label, value, hint, status }) => (
      <div key={label} className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd>
          <span className="block truncate text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
            {value}
          </span>
          {status ? (
            <StatusBadge {...status} className="mt-1 max-w-full" />
          ) : hint ? (
            <span className="block text-xs text-muted-foreground">{hint}</span>
          ) : null}
        </dd>
      </div>
    ))}
  </dl>
);

const TASK =
  "flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left outline-none pointer-coarse:min-h-14";
const TASK_LINK =
  "hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring";

/** What a pond asks for today. A tap opens the form that says it is done. */
export function TaskList({
  tasks,
  onOpen,
  hrefOf,
  short = false,
}: {
  tasks: Task[];
  /** On the screen of a crop. Left out for people who only read. */
  onOpen?: (task: Task) => void;
  /** In the list of ponds. */
  hrefOf?: (task: Task) => string;
  /** Titles only. */
  short?: boolean;
}) {
  return (
    <ul className="-mx-2 divide-y divide-border/60">
      {tasks.map((task) => {
        const words = (
          <>
            <KindIcon kind={task.opens} />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                {task.title}
                {task.urgent ? (
                  <StatusBadge label="Cần làm ngay" tone="critical" />
                ) : null}
              </span>
              {short ? null : (
                <span className="mt-0.5 block text-xs text-pretty text-muted-foreground">
                  {task.detail}
                </span>
              )}
            </span>
            {onOpen || hrefOf ? (
              <ChevronRight
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground"
              />
            ) : null}
          </>
        );
        return (
          <li key={task.id}>
            {onOpen ? (
              <button
                type="button"
                onClick={() => onOpen(task)}
                className={cn(TASK, TASK_LINK)}
              >
                {words}
              </button>
            ) : hrefOf ? (
              <NavLink href={hrefOf(task)} className={cn(TASK, TASK_LINK)}>
                {words}
              </NavLink>
            ) : (
              <div className={TASK}>{words}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** "treatment.lime-water" in the address opens that form on the screen of the crop. */
export const taskParam = ({ opens, step }: Pick<Task, "opens" | "step">) =>
  [opens, step].filter(Boolean).join(".");
