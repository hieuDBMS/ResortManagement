import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LiveStatus } from "@/components/manager/live-status";

const refresh = vi.fn();
const router = { refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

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
