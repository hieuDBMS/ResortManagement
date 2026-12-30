import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PeriodMove } from "@/components/manager/period-move";

const animate = vi.fn();
const from = () => animate.mock.calls.at(-1)?.[0][0].transform;

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  Element.prototype.animate = animate;
});

afterEach(() => {
  animate.mockReset();
  vi.unstubAllGlobals();
  // @ts-expect-error jsdom has no animations, and the other tests rely on that.
  delete Element.prototype.animate;
});

describe("figures of another period (FR-M10)", () => {
  it("come from the side where the period lies, and stay mounted", () => {
    const { rerender } = render(<PeriodMove at="2026-12">Tháng 12</PeriodMove>);
    const box = screen.getByText("Tháng 12");
    expect(animate).not.toHaveBeenCalled();

    rerender(<PeriodMove at="2026-11">Tháng 11</PeriodMove>);
    expect(from()).toBe("translateX(-1.5rem)");
    expect(screen.getByText("Tháng 11")).toBe(box);

    rerender(<PeriodMove at="2027-01">Tháng 1</PeriodMove>);
    expect(from()).toBe("translateX(1.5rem)");
  });

  it("do not move when the same period is read again", () => {
    const { rerender } = render(<PeriodMove at="2026-12">1</PeriodMove>);
    rerender(<PeriodMove at="2026-12">2</PeriodMove>);
    expect(animate).not.toHaveBeenCalled();
  });

  it("only fade around a button that is fixed to the screen", () => {
    const content = (
      <button className="max-md:floating-button" style={{ position: "fixed" }}>
        Ghi khoản thu
      </button>
    );
    const { rerender } = render(
      <PeriodMove at="2026-12">{content}</PeriodMove>,
    );
    rerender(<PeriodMove at="2026-11">{content}</PeriodMove>);
    expect(from()).toBe("none");
  });

  it("do not move for who asked for less motion", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const { rerender } = render(<PeriodMove at="2026-12">1</PeriodMove>);
    rerender(<PeriodMove at="2026-11">2</PeriodMove>);
    expect(animate).not.toHaveBeenCalled();
  });
});
