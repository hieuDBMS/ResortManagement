import { dateOf } from "@/lib/attendance/days";
import type {
  AttendanceMonth,
  DayValue,
  PersonDays,
} from "@/lib/attendance/types";

/**
 * Marks that are not saved yet (FR-H04). They lie over the saved month, so
 * they can be undone, and survive a reload until they are saved.
 */

export type Change = {
  /** Null clears the day. */
  value: DayValue | null;
  /** Version of the day when it was changed here; 0 when it was not marked. */
  base: number;
};
export type Changes = Record<string, Change>;
export type Edit = { person: string; day: number; value: DayValue | null };

export type Draft = {
  changes: Changes;
  /** What each step replaced, to undo it. */
  undo: Array<Record<string, Change | null>>;
  /** False until what was kept from before has been read. */
  ready: boolean;
};

export const EMPTY_DRAFT: Draft = { changes: {}, undo: [], ready: false };

export const keyOf = (person: string, day: number) => `${person}|${day}`;
export function fromKey(key: string) {
  const [person, day] = key.split("|");
  return { person, day: Number(day) };
}

type Saved = Pick<AttendanceMonth, "days">;
const savedAt = (month: Saved, key: string) => {
  const { person, day } = fromKey(key);
  return month.days[person]?.[day] ?? null;
};

export const sameValue = (a: DayValue | null, b: DayValue | null): boolean =>
  a === null || b === null
    ? a === b
    : a.code_id === b.code_id &&
      a.overtime_minutes === b.overtime_minutes &&
      a.overtime_kind === b.overtime_kind &&
      a.time_in === b.time_in &&
      a.time_out === b.time_out &&
      a.note === b.note;

/** Applies edits as one step. Back to the saved value is no change. */
export function applyEdits(draft: Draft, month: Saved, edits: Edit[]): Draft {
  const changes = { ...draft.changes };
  const before: Record<string, Change | null> = {};
  for (const { person, day, value } of edits) {
    const key = keyOf(person, day);
    const saved = savedAt(month, key);
    const current = changes[key];
    if (sameValue(current ? current.value : saved, value)) continue;
    if (!(key in before)) before[key] = current ?? null;
    if (sameValue(saved, value)) delete changes[key];
    // The base stays: it is what this person saw when they began.
    else changes[key] = { value, base: current?.base ?? saved?.version ?? 0 };
  }
  const [key, ...others] = Object.keys(before);
  if (!key) return draft;
  // Typing a note or hours is one step, not one for each letter.
  const last = draft.undo.at(-1);
  const typing =
    others.length === 0 &&
    last !== undefined &&
    Object.keys(last).length === 1 &&
    key in last &&
    draft.changes[key]?.value?.code_id !== undefined &&
    draft.changes[key]?.value?.code_id === changes[key]?.value?.code_id;
  return {
    ...draft,
    changes,
    undo: typing ? draft.undo : [...draft.undo, before].slice(-100),
  };
}

export function undoLast(draft: Draft): Draft {
  const last = draft.undo.at(-1);
  if (!last) return draft;
  const changes = { ...draft.changes };
  for (const [key, change] of Object.entries(last)) {
    if (change) changes[key] = change;
    else delete changes[key];
  }
  return { ...draft, changes, undo: draft.undo.slice(0, -1) };
}

/** After a save: what was sent is done; what was marked meanwhile stays. */
export function withoutSent(draft: Draft, sent: Changes): Draft {
  const changes = Object.fromEntries(
    Object.entries(draft.changes).filter(
      ([key, change]) => change !== sent[key],
    ),
  );
  return { ...draft, changes, undo: [] };
}

/** Changes that still differ from what is saved. */
export function openChanges(changes: Changes, month: Saved): Changes {
  return Object.fromEntries(
    Object.entries(changes).filter(
      ([key, { value }]) => !sameValue(savedAt(month, key), value),
    ),
  );
}

/** Days that somebody else changed after they were changed here. */
export const conflictsOf = (open: Changes, month: Saved): string[] =>
  Object.entries(open)
    .filter(([key, { base }]) => (savedAt(month, key)?.version ?? 0) !== base)
    .map(([key]) => key);

/** Keeps this person's marks over those of somebody else, or gives them up. */
export function settle(
  draft: Draft,
  month: Saved,
  keys: string[],
  keep: "mine" | "theirs",
): Draft {
  const changes = { ...draft.changes };
  for (const key of keys) {
    if (keep === "theirs") delete changes[key];
    else {
      changes[key] = {
        ...changes[key],
        base: savedAt(month, key)?.version ?? 0,
      };
    }
  }
  return { ...draft, changes, undo: [] };
}

/** The days of everybody with the changes on top; untouched people keep their object. */
export function merged(
  month: Saved,
  open: Changes,
): Record<string, Record<number, DayValue>> {
  const result: Record<string, Record<number, DayValue>> = { ...month.days };
  const copied = new Set<string>();
  for (const [key, { value }] of Object.entries(open)) {
    const { person, day } = fromKey(key);
    if (!copied.has(person)) {
      result[person] = { ...(result[person] as PersonDays | undefined) };
      copied.add(person);
    }
    if (value) result[person][day] = value;
    else delete result[person][day];
  }
  return result;
}

export type SentChange = Partial<Omit<DayValue, "code_id">> & {
  employee_id: string;
  work_date: string;
  version: number;
  code_id: string | null;
};

export const toSent = (month: string, changes: Changes): SentChange[] =>
  Object.entries(changes).map(([key, { value, base }]) => {
    const { person, day } = fromKey(key);
    return {
      employee_id: person,
      work_date: dateOf(month, day),
      version: base,
      ...(value
        ? {
            code_id: value.code_id,
            overtime_minutes: value.overtime_minutes,
            overtime_kind: value.overtime_kind,
            time_in: value.time_in,
            time_out: value.time_out,
            note: value.note,
          }
        : { code_id: null }),
    };
  });

// ------------------------------------------------------- Kept until it is saved

const KEY = "attendance-draft:";
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** Storage can be full, or switched off in a private window: work without. */
function tryStorage<T>(run: (storage: Storage) => T): T | null {
  try {
    return run(window.sessionStorage);
  } catch {
    return null;
  }
}

export const readStoredChanges = (month: string): Changes =>
  tryStorage((storage) => {
    const stored = JSON.parse(storage.getItem(KEY + month) ?? "null") as {
      savedAt: number;
      changes: Changes;
    } | null;
    return stored && Date.now() - stored.savedAt < MAX_AGE_MS
      ? stored.changes
      : null;
  }) ?? {};

export const storeChanges = (month: string, changes: Changes) =>
  tryStorage((storage) => {
    if (Object.keys(changes).length === 0) storage.removeItem(KEY + month);
    else {
      storage.setItem(
        KEY + month,
        JSON.stringify({ savedAt: Date.now(), changes }),
      );
    }
  });

/** For the sign-in page: the next person must not see the last one's marks. */
export const clearAttendanceDrafts = () =>
  tryStorage((storage) => {
    for (const key of Object.keys(storage)) {
      if (key.startsWith(KEY)) storage.removeItem(key);
    }
  });
