import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useRowLimit } from "@/components/manager/use-row-limit";

let idle: () => void;
beforeEach(() => {
  vi.stubGlobal("requestIdleCallback", (task: () => void) => {
    idle = task;
    return 1;
  });
  vi.stubGlobal("cancelIdleCallback", () => undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function List({ count }: { count: number }) {
  const rows = Array.from({ length: count }, (_, i) => i);
  const { visible, more } = useRowLimit(rows);
  return (
    <>
      <ul>
        {visible.map((row) => (
          <li key={row}>{row}</li>
        ))}
      </ul>
      {more}
    </>
  );
}
const drawn = () => screen.getAllByRole("listitem").length;

it("draws a screenful first and the rest when the device is idle (FR-M10)", () => {
  render(<List count={120} />);
  expect(drawn()).toBe(20);
  // The line below the list says from the start what will be there.
  expect(screen.getByText("Đang hiện 50/120 dòng")).toBeInTheDocument();
  act(() => idle());
  expect(drawn()).toBe(50);
  fireEvent.click(screen.getByText("Hiện thêm 50"));
  expect(drawn()).toBe(100);
});

it("draws a short list at once", () => {
  render(<List count={12} />);
  expect(drawn()).toBe(12);
});
