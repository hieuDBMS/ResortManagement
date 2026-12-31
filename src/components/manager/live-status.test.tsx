import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Arrivals, LiveStatus } from "@/components/manager/live-status";
import { forgetLoaded } from "@/lib/freshness";

const refresh = vi.fn();
const router = { refresh };
let pathname = "/dashboard";
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(),
}));

const MINUTE = 60_000;
let hidden = false;
let online = true;
const probe = vi.fn();

async function show(visible: boolean) {
  hidden = !visible;
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}
async function network(up: boolean) {
  online = up;
  await act(async () => {
    window.dispatchEvent(new Event(up ? "online" : "offline"));
  });
}
async function leaveFor(ms: number) {
  await show(false);
  vi.setSystemTime(Date.now() + ms);
  await show(true);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  hidden = false;
  online = true;
  refresh.mockReset();
  probe.mockReset().mockResolvedValue(new Response());
  vi.stubGlobal("fetch", probe);
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("LiveStatus (NFR-09)", () => {
  it("refreshes after the tab was away for a minute, not for a quick look", async () => {
    render(<LiveStatus />);
    await leaveFor(MINUTE / 2);
    expect(refresh).not.toHaveBeenCalled();
    await leaveFor(MINUTE);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("shows a lost network and refreshes when it is back", async () => {
    render(<LiveStatus />);
    await network(false);
    expect(screen.getByRole("status")).toHaveTextContent("Mất mạng");
    expect(refresh).not.toHaveBeenCalled();
    await network(true);
    expect(screen.getByRole("status")).not.toHaveTextContent("Mất mạng");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("leaves the screen alone when the server does not answer", async () => {
    probe.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<LiveStatus />);
    await leaveFor(MINUTE);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("says that the server is silent and checks again by itself (NFR-10)", async () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    probe.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<LiveStatus />);
    await leaveFor(MINUTE);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Máy chủ chưa trả lời",
    );
    probe.mockResolvedValue(new Response());
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("waits while a form is open, then refreshes on the next return", async () => {
    const { rerender } = render(
      <>
        <LiveStatus />
        <div role="dialog" />
      </>,
    );
    await leaveFor(MINUTE);
    expect(refresh).not.toHaveBeenCalled();
    rerender(<LiveStatus />);
    await leaveFor(1000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe("a screen kept by the browser (NFR-08)", () => {
  const screens = () => (
    <>
      <Arrivals />
      <LiveStatus />
    </>
  );
  let rerender: ReturnType<typeof render>["rerender"];
  async function goTo(path: string) {
    pathname = path;
    // As the router leaves it: LiveStatus reads the address from the browser.
    window.history.replaceState(null, "", path);
    await act(async () => rerender(screens()));
  }
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  beforeEach(() => {
    vi.useRealTimers();
    vi.useFakeTimers();
    forgetLoaded();
    pathname = "/dashboard";
    window.history.replaceState(null, "", pathname);
    ({ rerender } = render(screens()));
  });

  it("is loaded again behind the figures once it is older than a minute", async () => {
    await goTo("/finance/incomes");
    await wait(MINUTE);
    await goTo("/dashboard");
    expect(refresh).not.toHaveBeenCalled();
    await wait(2000);
    expect(refresh).toHaveBeenCalledTimes(1);
    // Now it is new again.
    await goTo("/finance/incomes");
    await goTo("/dashboard");
    await wait(5000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("is left alone when somebody only passes through", async () => {
    await goTo("/finance/incomes");
    await wait(MINUTE);
    await goTo("/dashboard");
    await wait(500);
    await goTo("/inventory/stock");
    await wait(5000);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("is left alone while it is new", async () => {
    await goTo("/finance/incomes");
    await wait(MINUTE / 2);
    await goTo("/dashboard");
    await wait(5000);
    expect(refresh).not.toHaveBeenCalled();
  });
});
