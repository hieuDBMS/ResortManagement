import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

const pictures = () => document.querySelectorAll("[data-leaving]").length;

function Form({ title, onClose }: { title: string; onClose?: () => void }) {
  return (
    <Sheet open onOpenChange={onClose}>
      <SheetContent side="bottom" aria-describedby={undefined}>
        <SheetTitle>{title}</SheetTitle>
        <input id="amount" name="amount" />
      </SheetContent>
    </Sheet>
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  Element.prototype.animate = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  // @ts-expect-error jsdom has no animations, and the other tests rely on that.
  delete Element.prototype.animate;
});

describe("a sheet that is taken off the page (FR-M10)", () => {
  it("leaves a picture that slides out and is gone soon", async () => {
    const { rerender } = render(<Form title="Ghi khoản thu" />);
    rerender(<></>);
    await Promise.resolve();
    // The sheet and the dark layer behind it. Nobody can reach them.
    expect(pictures()).toBe(2);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.querySelector("#amount,[name=amount]")).toBeNull();
    vi.advanceTimersByTime(200);
    expect(pictures()).toBe(0);
  });

  it("leaves none when another sheet takes its place", async () => {
    const { rerender } = render(<Form key="a" title="Ghi khoản thu" />);
    rerender(<Form key="b" title="Khoản thu 2" />);
    await Promise.resolve();
    expect(pictures()).toBe(0);
    expect(screen.getByRole("dialog")).toHaveTextContent("Khoản thu 2");
  });
});

describe("the grip of a sheet at the bottom of a phone (FR-M10)", () => {
  function pull(px: number, end: "pointerUp" | "pointerCancel" = "pointerUp") {
    const onClose = vi.fn();
    render(<Form title="Ghi khoản thu" onClose={onClose} />);
    const sheet = screen.getByRole("dialog");
    const grip = sheet.querySelector(".sheet-grip")!;
    // jsdom knows no finger that could be held.
    grip.setPointerCapture = vi.fn();
    const at = (clientY: number) => ({ clientY, isPrimary: true });
    fireEvent.pointerDown(grip, at(100));
    fireEvent.pointerMove(grip, at(100 + px));
    const followed = sheet.style.transform;
    fireEvent[end](grip, at(100 + px));
    return { onClose, followed };
  }

  it("follows the finger and closes when pulled far enough", () => {
    const { onClose, followed } = pull(120);
    expect(followed).toBe("translateY(120px)");
    expect(onClose).toHaveBeenCalledWith(false);
  });

  it("goes back after a short pull, or when the phone takes over", () => {
    expect(pull(10).onClose).not.toHaveBeenCalled();
    cleanup();
    expect(pull(200, "pointerCancel").onClose).not.toHaveBeenCalled();
  });
});
