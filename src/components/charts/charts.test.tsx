import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ColumnChart } from "@/components/charts/column-chart";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const chart = () => {
  render(
    <ColumnChart
      title="Thu và chi"
      series={[
        { name: "Thu", color: "blue" },
        { name: "Chi", color: "orange" },
      ]}
      data={[
        { label: "1/12", values: [5_000_000, 1_000_000] },
        { label: "2/12", values: [7_000_000, 2_000_000] },
      ]}
    />,
  );
  const plot = screen.getByRole("img");
  vi.spyOn(plot, "getBoundingClientRect").mockReturnValue({
    left: 0,
    width: 200,
  } as DOMRect);
  return plot;
};

describe("ColumnChart", () => {
  it("shows the column under the finger and keeps it when the finger lifts", () => {
    const plot = chart();
    expect(plot).not.toHaveAccessibleName(/2\/12/);
    const touch = { pointerType: "touch", clientY: 50 };
    // Scrolling the page with the finger on the chart picks nothing.
    fireEvent.pointerDown(plot, { ...touch, clientX: 150 });
    fireEvent.pointerMove(plot, { ...touch, clientX: 152, clientY: 90 });
    expect(plot).not.toHaveAccessibleName(/2\/12/);
    // Sliding sideways does.
    fireEvent.pointerDown(plot, { ...touch, clientX: 120 });
    fireEvent.pointerMove(plot, { ...touch, clientX: 150 });
    expect(plot).toHaveAccessibleName(/2\/12: Thu 7\.000\.000/);
    fireEvent.pointerLeave(plot, { pointerType: "touch" });
    expect(plot).toHaveAccessibleName(/2\/12/);
    // Sliding past the edge stays on the last column.
    fireEvent.pointerMove(plot, { clientX: 900, pointerType: "touch" });
    expect(plot).toHaveAccessibleName(/2\/12/);
  });

  it("can be read with the arrow keys", () => {
    const plot = chart();
    fireEvent.keyDown(plot, { key: "ArrowLeft" });
    expect(plot).toHaveAccessibleName(/2\/12/);
    fireEvent.keyDown(plot, { key: "ArrowLeft" });
    expect(plot).toHaveAccessibleName(/1\/12/);
    fireEvent.keyDown(plot, { key: "Escape" });
    expect(plot).not.toHaveAccessibleName(/1\/12/);
  });
});
