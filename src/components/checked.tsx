"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const PICKED = new Set(["date", "month", "time", "file", "checkbox", "radio"]);

/** "Quỹ chi (tùy chọn)" as it stands in the middle of a sentence. */
function inSentence(label: string) {
  const text = label.replace(/\s*\([^)]*\)/g, "").trim();
  return text.charAt(0).toLocaleLowerCase("vi") + text.slice(1);
}

/** What the browser found wrong, in the words of the app. */
export function whatIsWrong(control: Control, label: string): string {
  const { validity } = control;
  // Set by the app itself, so it is Vietnamese already.
  if (validity.customError) return control.validationMessage;
  if (validity.valueMissing) {
    const pick = control.tagName === "SELECT" || PICKED.has(control.type);
    return `${pick ? "Chọn" : "Nhập"} ${inSentence(label)}.`;
  }
  if (validity.typeMismatch && control.type === "email") {
    return "Email chưa đúng, ví dụ ten@gmail.com.";
  }
  if (validity.tooShort) {
    return `Cần ít nhất ${control.getAttribute("minlength")} ký tự.`;
  }
  const bound = (name: "min" | "max") => {
    const value = control.getAttribute(name) ?? "";
    return control.type === "date" ? formatDate(value) : value;
  };
  const day = control.type === "date" ? "ngày " : "";
  if (validity.rangeUnderflow) return `Sớm nhất là ${day}${bound("min")}.`;
  if (validity.rangeOverflow) return `Muộn nhất là ${day}${bound("max")}.`;
  return `Xem lại ${inSentence(label)}.`;
}

/**
 * Around the control of a form: what the browser finds missing is said under it, in Vietnamese,
 * and the first such field comes into view. The browser's own bubble speaks the language of
 * the phone, points at one field only and is gone after a few seconds.
 */
export function Checked({
  label,
  error,
  errorId,
  className,
  children,
}: {
  label: string;
  /** What the server or the form itself said. */
  error?: string;
  errorId?: string;
  className?: string;
  children: ReactNode;
}) {
  const [missing, setMissing] = useState<string>();
  const said = missing ?? error;

  function onInvalid(event: FormEvent<HTMLDivElement>) {
    const control = event.target as Control;
    event.preventDefault();
    setMissing(whatIsWrong(control, label));
    const first = control.form?.querySelector(
      ":is(input, select, textarea):invalid",
    );
    if (first !== control) return;
    control.focus({ preventScroll: true });
    control.scrollIntoView?.({ block: "center" });
  }
  const clear = () => setMissing(undefined);

  return (
    <div
      className={cn(
        missing && "[&_:is(input,select,textarea):invalid]:border-destructive",
        className,
      )}
      onInvalidCapture={onInvalid}
      onInputCapture={clear}
      onChangeCapture={clear}
    >
      {children}
      {said ? (
        <p
          id={errorId}
          role={missing ? "alert" : undefined}
          className="text-sm font-normal text-destructive"
        >
          {said}
        </p>
      ) : null}
    </div>
  );
}
