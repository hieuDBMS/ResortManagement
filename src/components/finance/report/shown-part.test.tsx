import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  ReportBar,
  ReportSection,
} from "@/components/finance/report/report-bar";

const nav = vi.hoisted(() => ({ search: "month=2026-11" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({
    prefetch,
    replace,
    onNavigate,
    ...props
  }: React.ComponentProps<"a"> & {
    prefetch?: unknown;
    replace?: unknown;
    onNavigate?: (event: { preventDefault: () => void }) => void;
  }) => {
    void prefetch;
    void replace;
    return (
      <a
        {...props}
        onClick={(event) => {
          event.preventDefault();
          onNavigate?.(event);
        }}
      />
    );
  },
}));

const replaceState = vi.spyOn(window.history, "replaceState");

beforeEach(() => {
  nav.search = "month=2026-11";
  vi.useFakeTimers();
  // No idle moment comes by itself: the parts that nobody asked for stay away.
  vi.stubGlobal("requestIdleCallback", () => 1);
  vi.stubGlobal("cancelIdleCallback", () => undefined);
  replaceState.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const report = () => (
  <>
    <ReportBar today="2026-12-18" />
    <ReportSection part="tong-quan">Lãi tháng này</ReportSection>
    <ReportSection part="ngay">Lịch thu chi</ReportSection>
  </>
);
const marked = () => screen.getByRole("link", { current: "page" });
/** One picture of the browser and what waits for it. */
const picture = () => act(() => vi.advanceTimersByTime(20));

it("marks a tapped part first, then shows it, then tells the address", () => {
  const { rerender } = render(report());
  expect(screen.queryByText("Lịch thu chi")).toBeNull();

  fireEvent.click(screen.getByRole("link", { name: "Theo ngày" }));
  expect(marked()).toHaveTextContent("Theo ngày");
  expect(screen.getByText("Lãi tháng này")).toBeVisible();
  expect(screen.queryByText("Lịch thu chi")).toBeNull();

  picture();
  expect(screen.getByText("Lịch thu chi")).not.toHaveClass("hidden");
  expect(screen.getByText("Lãi tháng này")).toHaveClass("hidden");

  picture();
  expect(replaceState).toHaveBeenCalledWith(
    null,
    "",
    "/finance/reports?month=2026-11&view=ngay",
  );

  // From here on the address says it, so "Back" works too.
  nav.search = "month=2026-11&view=ngay";
  rerender(report());
  expect(marked()).toHaveTextContent("Theo ngày");
  nav.search = "month=2026-11";
  rerender(report());
  expect(marked()).toHaveTextContent("Tổng quan");
  expect(screen.getByText("Lịch thu chi")).toHaveClass("hidden");
});

it("follows the last of several quick taps", () => {
  render(report());
  fireEvent.click(screen.getByRole("link", { name: "Theo ngày" }));
  fireEvent.click(screen.getByRole("link", { name: "Phân tích" }));
  picture();
  picture();
  picture();
  expect(marked()).toHaveTextContent("Phân tích");
  expect(replaceState).toHaveBeenLastCalledWith(
    null,
    "",
    "/finance/reports?month=2026-11&view=phan-tich",
  );
});

it("has every part on the page when the report is printed", () => {
  render(report());
  expect(screen.queryByText("Lịch thu chi")).toBeNull();
  // The browser takes its picture of the page right after this event.
  act(() => void window.dispatchEvent(new Event("beforeprint")));
  expect(screen.getByText("Lịch thu chi")).toHaveClass("print:block");
});
