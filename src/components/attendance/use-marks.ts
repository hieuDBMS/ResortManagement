"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useState,
  useTransition,
} from "react";

import { saveMarks } from "@/app/(manager)/attendance/actions";
import type { FormState } from "@/app/(manager)/finance/actions";
import { codesById, dateOf, whyNot } from "@/lib/attendance/days";
import {
  applyEdits,
  conflictsOf,
  EMPTY_DRAFT,
  merged,
  openChanges,
  readStoredChanges,
  settle,
  storeChanges,
  toSent,
  undoLast,
  withoutSent,
  type Changes,
  type Draft,
  type Edit,
} from "@/lib/attendance/draft";
import type { AttendanceSheet } from "@/lib/attendance/types";

const OFFLINE =
  "Đang mất mạng nên chưa lưu. Công đã chấm vẫn còn đây, hãy lưu khi có mạng.";
const NO_ANSWER =
  "Mất kết nối khi đang lưu. Hãy bấm lưu lại khi có mạng, lưu hai lần cũng không sai.";

/**
 * The marks of a month while they are being made (FR-H03, FR-H04): the saved days
 * with the changes on top, undo, and saving them together.
 */
export function useMarks(sheet: AttendanceSheet, canEdit: boolean) {
  const [draft, update] = useReducer(
    (current: Draft, change: (draft: Draft) => Draft) => change(current),
    EMPTY_DRAFT,
  );
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  const { month } = sheet;
  /** The month is closed, or this person only looks. */
  const locked = sheet.closed_at !== null || !canEdit;

  // Read after the first render: the server knows nothing of them.
  useEffect(() => {
    const changes = readStoredChanges(month);
    update((current) => ({ ...current, changes, ready: true }));
  }, [month]);
  useEffect(() => {
    if (draft.ready) storeChanges(month, draft.changes);
  }, [month, draft.ready, draft.changes]);

  const codes = useMemo(() => codesById(sheet.codes), [sheet.codes]);
  const open = useMemo(
    () => (locked ? {} : openChanges(draft.changes, sheet)),
    [locked, draft.changes, sheet],
  );
  const values = useMemo(() => merged(sheet, open), [sheet, open]);
  const conflicts = useMemo(() => conflictsOf(open, sheet), [open, sheet]);
  const count = Object.keys(open).length;

  useEffect(() => {
    if (count === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [count]);

  /** Marks days. Those that cannot be marked are left out, and it says why. */
  const mark = useCallback(
    (edits: Edit[]) => {
      if (locked) return;
      const people = new Map(sheet.people.map((p) => [p.id, p]));
      let refused: string | null = null;
      const allowed = edits.filter(({ person, day, value }) => {
        const who = people.get(person);
        const why = who
          ? whyNot(who, dateOf(month, day), value, codes, sheet.today)
          : "Nhân viên này không còn trong tháng.";
        refused ??= why;
        return why === null;
      });
      setState(refused ? { message: refused } : {});
      if (allowed.length > 0) {
        update((current) => applyEdits(current, sheet, allowed));
      }
    },
    [locked, codes, month, sheet, update],
  );

  function save() {
    if (count === 0 || pending) return;
    if (!navigator.onLine) {
      setState({ message: OFFLINE });
      return;
    }
    const sent: Changes = open;
    startTransition(async () => {
      let result: FormState;
      try {
        result = await saveMarks(month, toSent(month, sent));
      } catch {
        setState({ message: NO_ANSWER });
        return;
      }
      startTransition(() => {
        setState(result);
        if (result.ok) update((current) => withoutSent(current, sent));
      });
    });
  }

  return {
    values,
    codes,
    open,
    count,
    conflicts,
    locked,
    state,
    pending,
    mark,
    save,
    say: (message: string) => setState({ message }),
    canUndo: draft.undo.length > 0,
    undo: () => {
      setState({});
      update(undoLast);
    },
    settle: (keep: "mine" | "theirs") => {
      setState({});
      update((current) => settle(current, sheet, conflicts, keep));
    },
  };
}

export type Marks = ReturnType<typeof useMarks>;
