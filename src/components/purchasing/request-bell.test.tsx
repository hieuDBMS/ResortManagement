import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RequestBell } from "@/components/purchasing/request-bell";
import { toAlert, type RequestAlert } from "@/lib/purchasing/alerts";
import { REQUEST } from "@/test/purchasing-fixtures";

let pathname = "/finance/reports";
const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ refresh }),
}));

const BOSS = "boss";
const TOWELS = toAlert(REQUEST, "pending", BOSS);
const PILLOWS: RequestAlert = { ...TOWELS, id: "2", title: "Mua gối" };
const bell = (initial: RequestAlert[] | null) => (
  <RequestBell kind="pending" userId={BOSS} initial={initial} />
);
const card = () => screen.queryByRole("region", { name: "Đề xuất mới" });
const tap = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

const fetchMock = vi.fn();
const answer = (requests: RequestAlert[]) =>
  fetchMock.mockImplementation(async () => Response.json({ requests }));
const minute = () => act(() => vi.advanceTimersByTimeAsync(60_000));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  refresh.mockClear();
  localStorage.clear();
  pathname = "/finance/reports";
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("telling an approver what waits (FR-P07)", () => {
  it("leads straight to a new request, and says what it is about", () => {
    render(bell([TOWELS]));
    expect(card()).toHaveTextContent("Mua khăn cho phòng mới");
    expect(card()).toHaveTextContent("Lan · Buồng phòng · 2 món");
    expect(card()).toHaveTextContent(/850\.000/);
    expect(card()).toHaveTextContent("chưa gồm 1 món chưa có giá");
    expect(screen.getByRole("link", { name: "Xem và duyệt" })).toHaveAttribute(
      "href",
      `/purchasing/${REQUEST.id}`,
    );
  });

  it("does not repeat what was put off, but keeps counting it", () => {
    const { unmount } = render(bell([TOWELS]));
    tap("Để sau");
    expect(card()).toBeNull();
    unmount();
    const { rerender } = render(bell([TOWELS]));
    expect(card()).toBeNull();
    expect(
      screen.getByRole("button", { name: "1 đề xuất mua hàng chờ duyệt" }),
    ).toBeInTheDocument();
    // Changed and sent again.
    rerender(bell([{ ...TOWELS, version: 5 }]));
    expect(card()).not.toBeNull();
  });

  it("shows several in one card and opens the panel with all", () => {
    render(bell([TOWELS, PILLOWS]));
    expect(card()).toHaveTextContent("2 đề xuất mới chờ duyệt");
    tap("Xem 2 đề xuất");
    expect(card()).toBeNull();
    expect(screen.getByRole("dialog")).toHaveTextContent("Mua gối");
    expect(screen.getAllByText("Mới")).toHaveLength(2);
  });

  it("closes the panel once the request is there, and not again on return", () => {
    const { rerender } = render(bell([TOWELS, PILLOWS]));
    tap("Xem 2 đề xuất");
    pathname = "/purchasing/2";
    rerender(bell([TOWELS, PILLOWS]));
    expect(screen.queryByRole("dialog")).toBeNull();
    pathname = "/finance/reports";
    rerender(bell([TOWELS, PILLOWS]));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("waits with the card while another request is being decided", () => {
    pathname = "/purchasing/2";
    const { rerender } = render(bell([TOWELS, PILLOWS]));
    expect(card()).toBeNull();
    pathname = "/dashboard";
    rerender(bell([TOWELS, PILLOWS]));
    expect(card()).toHaveTextContent("Mua khăn cho phòng mới");
    expect(card()).not.toHaveTextContent("Mua gối");
  });

  it("is silent about one's own request and the one on screen", () => {
    const { rerender } = render(bell([{ ...TOWELS, own: true }]));
    expect(card()).toBeNull();
    pathname = "/purchasing/2";
    rerender(bell([PILLOWS]));
    expect(card()).toBeNull();
    pathname = "/dashboard";
    rerender(bell([PILLOWS]));
    expect(card()).toBeNull();
  });
});

describe("telling a manager what was approved (FR-P08)", () => {
  const approval = (decided_by: string) =>
    toAlert(
      {
        ...REQUEST,
        status: "approved",
        decided_by,
        decided_by_name: "Dung Hòa",
        decided_at: "2026-12-21T03:00:00Z",
      },
      "approved",
      "manager",
    );
  const managerBell = (row: RequestAlert) => (
    <RequestBell kind="approved" userId="manager" initial={[row]} />
  );

  it("says who approved it, and counts it until it is seen", () => {
    render(managerBell(approval(BOSS)));
    expect(card()).toHaveTextContent("Đề xuất đã được duyệt");
    expect(card()).toHaveTextContent("Dung Hòa duyệt 21/12/2026 10:00");
    expect(screen.getByRole("link", { name: "Xem đề xuất" })).toHaveAttribute(
      "href",
      `/purchasing/${REQUEST.id}`,
    );
    expect(
      screen.getByRole("button", {
        name: "1 đề xuất mua hàng vừa được duyệt",
      }),
    ).toBeInTheDocument();
    tap("Đã biết");
    expect(card()).toBeNull();
    // Still in the panel, without a number on the bell.
    tap("Đề xuất đã duyệt");
    expect(screen.getByRole("dialog")).toHaveTextContent(REQUEST.title);
  });

  it("does not report the manager's own approval", () => {
    render(managerBell(approval("manager")));
    expect(card()).toBeNull();
  });
});

describe("a screen that stays open", () => {
  it("announces what comes in, and refreshes a screen with the list", async () => {
    pathname = "/dashboard";
    render(bell([]));
    expect(fetchMock).not.toHaveBeenCalled();
    answer([TOWELS]);
    await minute();
    expect(card()).not.toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
    await minute();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("keeps what it shows when the server does not answer", async () => {
    render(bell([TOWELS]));
    fetchMock.mockRejectedValue(new TypeError("offline"));
    await minute();
    expect(fetchMock).toHaveBeenCalled();
    expect(card()).not.toBeNull();
  });

  it("asks at once when the first read failed", async () => {
    answer([TOWELS]);
    render(bell(null));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(card()).not.toBeNull();
  });

  it("does not ask while nobody looks", async () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    render(bell([]));
    await minute();
    expect(fetchMock).not.toHaveBeenCalled();
    hidden.mockRestore();
    answer([TOWELS]);
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(card()).not.toBeNull();
  });

  it("drops an answer from before a decision", async () => {
    let reply: (response: Response) => void = () => {};
    fetchMock.mockReturnValue(new Promise((resolve) => (reply = resolve)));
    const { rerender } = render(bell([TOWELS]));
    await minute();
    rerender(bell([]));
    await act(async () => {
      reply(Response.json({ requests: [TOWELS] }));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(card()).toBeNull();
  });
});
