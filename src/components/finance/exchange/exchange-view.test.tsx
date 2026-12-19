import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ExchangeView } from "@/components/finance/exchange/exchange-view";
import type { ExchangeRates } from "@/lib/exchange/rates";

const START = "2026-12-19T03:05:00.000Z";
const RATES: ExchangeRates = {
  source: "vietcombank",
  quotedAt: START,
  fetchedAt: START,
  rates: [
    { code: "USD", cash: 25840, transfer: 25870, sell: 26250 },
    { code: "KRW", cash: 16.75, transfer: 18.61, sell: 20.19 },
    { code: "INR", cash: null, transfer: 280.2, sell: 292.27 },
  ],
};

const fetchMock = vi.fn();
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(START) });
  vi.stubGlobal("fetch", fetchMock.mockReset());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const vnd = () => screen.getByLabelText("Số tiền Việt Nam");
const type = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } });
const minutes = (count: number) =>
  act(() => vi.advanceTimersByTimeAsync(count * 60_000));

it("converts both ways and follows the chosen currency and price", () => {
  render(<ExchangeView initial={RATES} />);
  expect(vnd()).toHaveValue("2.584.000");
  type(screen.getByLabelText("Trường hợp"), "sell");
  expect(vnd()).toHaveValue("2.625.000");
  type(screen.getByLabelText("Trường hợp"), "cash");
  type(screen.getByLabelText("Ngoại tệ"), "KRW");
  type(vnd(), "1000000");
  expect(screen.getByLabelText("Số tiền KRW")).toHaveValue("59.701");
  type(vnd(), "");
  expect(screen.getByLabelText("Số tiền KRW")).toHaveValue("");
});

it("says when the bank does not buy notes of a currency", () => {
  render(<ExchangeView initial={RATES} />);
  type(screen.getByLabelText("Ngoại tệ"), "INR");
  expect(screen.getByText(/^Giá mua chuyển khoản: 1 INR/)).toBeInTheDocument();
});

it("never uses another currency's rate when one is missing", () => {
  render(<ExchangeView initial={RATES} />);
  type(screen.getByLabelText("Ngoại tệ"), "JPY");
  expect(screen.getByText("Chưa có tỷ giá cho JPY.")).toBeInTheDocument();
  expect(vnd()).toHaveValue("");
});

it("takes new rates while open and keeps what was typed", async () => {
  fetchMock.mockImplementation(async () =>
    Response.json({
      ...RATES,
      fetchedAt: "2026-12-19T03:06:00.000Z",
      rates: [{ code: "USD", cash: 26000, transfer: 26030, sell: 26400 }],
    }),
  );
  render(<ExchangeView initial={RATES} />);
  type(screen.getByLabelText("Số tiền USD"), "10");
  await minutes(2);
  expect(screen.getByLabelText("Số tiền USD")).toHaveValue("10");
  expect(vnd()).toHaveValue("260.000");
});

it("keeps the last rates without a network and says when they are old", async () => {
  fetchMock.mockRejectedValue(new Error("offline"));
  render(<ExchangeView initial={RATES} />);
  await minutes(5);
  expect(screen.getByText("Đang tự cập nhật")).toBeInTheDocument();
  await minutes(30);
  expect(screen.getByText("Tỷ giá có thể đã cũ")).toBeInTheDocument();
  expect(vnd()).toHaveValue("2.584.000");
});

it("does not call the middle rate of the second source a bank price", () => {
  render(
    <ExchangeView
      initial={{
        ...RATES,
        source: "reference",
        rates: [{ code: "USD", cash: null, transfer: 26000, sell: null }],
      }}
    />,
  );
  expect(screen.getByText("Nguồn dự phòng")).toBeInTheDocument();
  expect(screen.queryByLabelText("Trường hợp")).not.toBeInTheDocument();
  expect(screen.getByText(/không phải giá mua bán/)).toBeInTheDocument();
});
