import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { NavLink } from "@/components/manager/nav-link";

vi.mock("next/link", () => ({
  default: ({ prefetch, ...props }: { prefetch?: unknown }) => (
    <a {...props} data-prefetch={String(prefetch)} />
  ),
  useLinkStatus: () => ({ pending: false }),
}));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const loads = () => screen.getByRole("link").dataset.prefetch;
const wait = () => act(() => vi.advanceTimersByTimeAsync(5000));

it("loads nothing ahead until someone points at the link (NFR-12)", async () => {
  render(<NavLink href="/staff">Nhân viên</NavLink>);
  await wait();
  expect(loads()).toBe("false");
  fireEvent.mouseEnter(screen.getByRole("link"));
  expect(loads()).toBe("true");
  fireEvent.mouseLeave(screen.getByRole("link"));
  expect(loads()).toBe("false");
});

it("loads the data on touch, as a phone has no pointer", () => {
  render(
    <NavLink href="/finance/reports" preload="frame">
      Báo cáo
    </NavLink>,
  );
  expect(loads()).toBe("auto");
  fireEvent.touchStart(screen.getByRole("link"));
  expect(loads()).toBe("true");
});

it("loads the data of a daily screen after this one had its turn", async () => {
  render(
    <NavLink href="/finance/incomes" preload="data">
      Khoản thu
    </NavLink>,
  );
  expect(loads()).toBe("auto");
  await wait();
  expect(loads()).toBe("true");
});
