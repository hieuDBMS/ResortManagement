"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Question = {
  title: string;
  /** What happens then, and whether it can be taken back. */
  text?: string;
  /** The button that does it: a verb, never "OK". */
  yes: string;
  /** The button that changes nothing. */
  no?: string;
  /** Loses or deletes something. */
  destructive?: boolean;
};

type Reason = {
  label: string;
  placeholder?: string;
  maxLength: number;
  /** The usual answers, one tap each. */
  usual?: readonly string[];
};

type Open = {
  question: Question;
  reason?: Reason;
  answer: (value: string | null) => void;
};

let open: Open | null = null;
let hosts = 0;
const listeners = new Set<() => void>();

function show(next: Open | null) {
  open = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function put(question: Question, reason?: Reason) {
  open?.answer(null);
  return new Promise<string | null>((answer) =>
    show({ question, reason, answer }),
  );
}

/**
 * Asks before something is lost, in the look of the app. The browser's own box carries the address
 * of the site, and the browsers inside chat apps may leave it out, so that the button does nothing.
 */
export async function ask(question: Question): Promise<boolean> {
  if (hosts === 0) {
    return window.confirm([question.title, question.text].join(" ").trim());
  }
  return (await put(question)) !== null;
}

/** The same with a reason, which has to be given. `null`: nothing should happen. */
export async function askReason(
  question: Question,
  reason: Reason,
): Promise<string | null> {
  const said =
    hosts === 0 ? window.prompt(question.title) : await put(question, reason);
  return said?.trim() || null;
}

/** For a form that is about to be closed. */
export const askToLeave = (what = "Thay đổi chưa được lưu.") =>
  ask({
    title: "Đóng mà không lưu?",
    text: what,
    yes: "Bỏ, không lưu",
    no: "Ở lại",
    destructive: true,
  });

/** Where the questions of `ask` appear: once per page, beside its content. */
export function AskHost() {
  const current = useSyncExternalStore(
    subscribe,
    () => open,
    () => null,
  );
  useEffect(() => {
    const giveUp = () => {
      open?.answer(null);
      show(null);
    };
    hosts += 1;
    // "Back" on the phone: the question belongs to the screen that is left.
    window.addEventListener("popstate", giveUp);
    return () => {
      hosts -= 1;
      window.removeEventListener("popstate", giveUp);
      if (hosts === 0) giveUp();
    };
  }, []);
  if (!current) return null;
  return <AskDialog key={current.question.title} current={current} />;
}

function AskDialog({ current }: { current: Open }) {
  const { question, reason } = current;
  const [said, setSaid] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const ready = !reason || said.trim() !== "";

  function answer(value: string | null) {
    show(null);
    current.answer(value);
  }

  return (
    <Dialog open onOpenChange={(next) => !next && answer(null)}>
      <DialogContent
        {...(question.text ? {} : { "aria-describedby": undefined })}
        className="sm:max-w-md"
      >
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            // A form of the page may hold what asked.
            event.stopPropagation();
            if (ready) answer(said);
            else input.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>{question.title}</DialogTitle>
            {question.text ? (
              <DialogDescription>{question.text}</DialogDescription>
            ) : null}
          </DialogHeader>
          {reason ? (
            <div className="space-y-2">
              {reason.usual ? (
                <div className="flex flex-wrap gap-2">
                  {reason.usual.map((text) => (
                    <Button
                      key={text}
                      type="button"
                      variant={said === text ? "default" : "outline"}
                      size="sm"
                      aria-pressed={said === text}
                      onClick={() => setSaid(text)}
                    >
                      {text}
                    </Button>
                  ))}
                </div>
              ) : null}
              <Label htmlFor="ask-reason">{reason.label}</Label>
              <Input
                ref={input}
                id="ask-reason"
                value={said}
                placeholder={reason.placeholder}
                maxLength={reason.maxLength}
                autoComplete="off"
                onChange={(event) => setSaid(event.target.value)}
              />
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => answer(null)}
            >
              {question.no ?? "Quay lại"}
            </Button>
            <Button
              type="submit"
              variant={question.destructive ? "destructive" : "default"}
              disabled={!ready}
            >
              {question.yes}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
