import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WeighScreen } from "@/components/fish/weigh-screen";
import { openLot } from "@/lib/fish/store";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams({ lot: current }),
}));
// No network at all: everything below has to work at a pond.
vi.mock("@/lib/fish/send", () => ({
  sendLot: vi.fn(async () => ({ failure: "unanswered" })),
}));

let current = "";
let count = 0;

beforeEach(() => {
  localStorage.clear();
  current = `00000000-0000-4000-8000-${String(++count).padStart(12, "0")}`;
  openLot(current).apply({
    lot: { buyer_name: "Anh Ba", box_rule: "kg", box_size: 100 },
  });
  vi.useFakeTimers({
    now: Date.UTC(2026, 10, 3, 11),
    toFake: ["Date", "setTimeout", "clearTimeout"],
  });
  render(<WeighScreen />);
});
afterEach(() => vi.useRealTimers());

const press = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
async function weigh(...weights: string[]) {
  for (const kg of weights) {
    vi.setSystemTime(Date.now() + 15_000);
    for (const key of kg) await press(key);
    await press(/^Lưu/);
  }
}
const boxNumber = () =>
  screen.getByRole("button", { name: /^Hộp \d+\. Chọn/ }).textContent;
const kgOfBox = () =>
  screen.getByRole("region", { name: "Hộp đang cân" }).textContent;

describe("weighing (FR-W02, FR-W03)", () => {
  it("goes to the next box by itself when one is full", async () => {
    await weigh("34", "33", "30");
    expect(boxNumber()).toBe("1");
    expect(kgOfBox()).toContain("97 kg");
    await weigh("15,5");
    expect(boxNumber()).toBe("2");
    expect(kgOfBox()).toContain("0 rổ");
    expect(screen.getByRole("status", { name: "" })).toBeInTheDocument();
    await weigh("20");
    expect(boxNumber()).toBe("2");
    expect(kgOfBox()).toContain("20 kg");
  });

  it("counts baskets, 25 to a box, unless the lot says otherwise", async () => {
    await act(async () => {
      openLot(current).apply({ lot: { box_rule: "baskets", box_size: 25 } });
    });
    await weigh(...Array.from({ length: 24 }, (_, i) => String(20 + (i % 5))));
    expect(boxNumber()).toBe("1");
    expect(kgOfBox()).toContain("24 rổ · còn 1 rổ");
    await weigh("21");
    expect(boxNumber()).toBe("2");
    expect(screen.getByText(/^Hộp 1 đủ 25 rổ, 547 kg/)).toBeInTheDocument();
  });

  it("keeps the table of a full box in sight until the next weight is typed", async () => {
    await weigh("60", "50");
    expect(boxNumber()).toBe("2");
    expect(
      screen.getByText(/^Bảng của hộp 1, vừa xong: 2 rổ, 110 kg/),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: /^Rổ 2: 50 kg/ })).toBeVisible();
    await press("7");
    expect(screen.queryByText(/vừa xong/)).toBeNull();
    expect(screen.queryByRole("button", { name: /^Rổ 2: 50 kg/ })).toBeNull();
  });

  it("offers to do by itself what is tapped after as many baskets every time", async () => {
    await act(async () => {
      openLot(current).apply({ lot: { box_rule: "manual" } });
    });
    await weigh("20", "21", "22");
    await press("Sang hộp mới");
    expect(screen.queryByRole("button", { name: "Đồng ý" })).toBeNull();
    await weigh("20", "21", "22");
    await press("Sang hộp mới");
    expect(screen.getByText(/^Hộp nào cũng 3 rổ/)).toBeVisible();
    await press("Đồng ý");
    await weigh("20", "21");
    expect(boxNumber()).toBe("3");
    await weigh("22");
    expect(boxNumber()).toBe("4");
  });

  it("goes back by itself when the basket that filled a box is taken out", async () => {
    await weigh("60", "50");
    expect(boxNumber()).toBe("2");
    await press("Bỏ rổ vừa cân");
    expect(boxNumber()).toBe("1");
    expect(kgOfBox()).toContain("60 kg");
    // Brought back, the box is full again.
    await press("Ghi lại");
    expect(boxNumber()).toBe("2");
  });

  it("puts more on a full box when told to", async () => {
    await weigh("60", "50");
    await press("Vẫn hộp 1");
    await weigh("12", "13");
    expect(boxNumber()).toBe("1");
    expect(kgOfBox()).toContain("135 kg");
    await press("Sang hộp mới");
    expect(boxNumber()).toBe("2");
  });

  it("joins a box that was started too early, and the number goes down", async () => {
    await weigh("20");
    await press("Sang hộp mới");
    await weigh("15");
    expect(boxNumber()).toBe("2");
    await press("Về hộp trước");
    await press("Gộp hộp 2 vào");
    expect(boxNumber()).toBe("1");
    expect(kgOfBox()).toContain("35 kg");
    await press("Hoàn tác");
    expect(kgOfBox()).toContain("20 kg");
    await press("Tới hộp sau");
    expect(boxNumber()).toBe("2");
  });

  it("asks once about a weight that looks like a slip", async () => {
    await weigh("15", "16", "14", "15", "17");
    await weigh("99");
    expect(screen.getByText(/nặng hơn hẳn/)).toBeInTheDocument();
    expect(kgOfBox()).toContain("77 kg");
    await press(/^Vẫn lưu/);
    expect(boxNumber()).toBe("2");
  });

  it("corrects a basket, and cuts a box where the next one began", async () => {
    await weigh("20", "21", "22");
    await press(/^Rổ 2: 21 kg/);
    fireEvent.change(screen.getByLabelText("Số kg"), {
      target: { value: "25" },
    });
    await press("Lưu");
    expect(kgOfBox()).toContain("67 kg");
    await press(/^Rổ 3: 22 kg/);
    await press(/Tách từ đây/);
    // The next basket belongs to the box that was cut off.
    expect(boxNumber()).toBe("2");
    expect(kgOfBox()).toContain("22 kg");
  });

  it("keeps every basket while there is no network", async () => {
    await weigh("20", "21");
    expect(screen.getByText(/^Chờ mạng/)).toBeInTheDocument();
    const kept = Object.keys(localStorage).filter((key) =>
      key.includes(":basket:"),
    );
    expect(kept).toHaveLength(2);
  });

  it("does not take a weight of nothing", async () => {
    await press("0");
    expect(screen.getByRole("button", { name: /^Lưu/ })).toBeDisabled();
    fireEvent.keyDown(window, { key: "Enter" });
    expect(kgOfBox()).toContain("0 rổ");
  });

  it("listens to a real keyboard", async () => {
    for (const key of ["3", "4", ",", "5", "Enter"]) {
      await act(async () => {
        fireEvent.keyDown(window, { key });
      });
    }
    expect(kgOfBox()).toContain("34,5 kg");
  });
});
