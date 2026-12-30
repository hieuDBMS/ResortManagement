import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useGlide } from "@/components/manager/use-glide";

const animate = vi.fn();

function Switch({ chosen }: { chosen: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  useGlide(box);
  return (
    <div ref={box}>
      {["Ngày", "Tuần", "Tháng"].map((name) => (
        <button key={name} aria-pressed={name === chosen}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** Three options beside each other, 100 px wide, the last one 150. */
function place() {
  screen.getAllByRole("button").forEach((button, index) => {
    button.getBoundingClientRect = () =>
      new DOMRect(index * 100, 0, index === 2 ? 150 : 100, 40);
  });
}

function reduceMotion(matches: boolean) {
  vi.stubGlobal("matchMedia", () => ({ matches }));
}

beforeEach(() => {
  reduceMotion(false);
  vi.stubGlobal(
    "DOMMatrix",
    class {
      a = 1;
      d = 1;
      e = 0;
      f = 0;
    },
  );
  Element.prototype.animate = animate;
});

afterEach(() => {
  animate.mockReset();
  vi.unstubAllGlobals();
  // @ts-expect-error jsdom has no animations, and the other tests rely on that.
  delete Element.prototype.animate;
});

describe("the mark of what is chosen (FR-M10)", () => {
  it("glides from the option before it", async () => {
    const { rerender } = render(<Switch chosen="Ngày" />);
    place();
    expect(animate).not.toHaveBeenCalled();

    await act(async () => rerender(<Switch chosen="Tháng" />));
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.contexts[0]).toBe(
      screen.getByRole("button", { name: "Tháng" }),
    );
    const [frames, options] = animate.mock.calls[0];
    expect(frames[0].transform).toBe(
      `translate(-200px, 0px) scale(${100 / 150}, 1)`,
    );
    expect(frames[1].transform).toBe("none");
    expect(options.pseudoElement).toBe("::before");
  });

  it("remembers the last option while none is chosen for a moment", async () => {
    const { rerender } = render(<Switch chosen="Tuần" />);
    place();
    await act(async () => rerender(<Switch chosen={null} />));
    expect(animate).not.toHaveBeenCalled();
    await act(async () => rerender(<Switch chosen="Ngày" />));
    expect(animate.mock.calls[0][0][0].transform).toBe(
      "translate(100px, 0px) scale(1, 1)",
    );
  });

  it("stands still for who asked for less motion", async () => {
    reduceMotion(true);
    const { rerender } = render(<Switch chosen="Ngày" />);
    place();
    await act(async () => rerender(<Switch chosen="Tuần" />));
    expect(animate).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Tuần" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
