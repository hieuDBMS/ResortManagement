import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ScanReceipt } from "@/components/finance/scan-receipt";

const scanFinanceDocument = vi.fn();
// A network failure is a plain rejected promise: vi.fn reports rejections it
// returns as test failures, even when the component catches them.
let offline = false;
vi.mock("@/app/(manager)/finance/scan-action", () => ({
  scanFinanceDocument: (...args: unknown[]) =>
    offline
      ? Promise.reject(new Error("offline"))
      : scanFinanceDocument(...args),
}));

const pdf = () => new File(["%PDF-1.7"], "hd.pdf", { type: "application/pdf" });

beforeEach(() => {
  scanFinanceDocument.mockReset();
  offline = false;
});

describe("ScanReceipt (FR-F08)", () => {
  it("sends the picked file and hands the result to the form", async () => {
    const result = {
      kind: "expense",
      amount: 500_000,
      lines: [],
      warnings: ["Ảnh hơi mờ ở phần tổng tiền."],
    };
    scanFinanceDocument.mockResolvedValue({ ok: true, data: result });
    const onScanned = vi.fn();
    render(<ScanReceipt kind="expense" onScanned={onScanned} />);

    fireEvent.change(screen.getByLabelText("Chọn tệp hóa đơn"), {
      target: { files: [pdf()] },
    });

    await waitFor(() => expect(onScanned).toHaveBeenCalledWith(result));
    const sent = scanFinanceDocument.mock.calls[0][0] as FormData;
    expect(sent.get("kind")).toBe("expense");
    expect((sent.get("file") as File).name).toBe("hd.pdf");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Đã điền từ hóa đơn",
    );
    expect(
      screen.getByText("Ảnh hơi mờ ở phần tổng tiền."),
    ).toBeInTheDocument();
  });

  it("shows the error and leaves the form alone when reading fails", async () => {
    scanFinanceDocument.mockResolvedValue({
      message: "Không đọc được hóa đơn.",
    });
    const onScanned = vi.fn();
    render(<ScanReceipt kind="income" onScanned={onScanned} />);

    fireEvent.change(screen.getByLabelText("Chụp ảnh hóa đơn"), {
      target: { files: [pdf()] },
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Không đọc được hóa đơn.",
    );
    expect(onScanned).not.toHaveBeenCalled();
  });

  it("says the network failed when the action cannot be reached", async () => {
    offline = true;
    render(<ScanReceipt kind="invoice" onScanned={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Chọn tệp hóa đơn"), {
      target: { files: [pdf()] },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(/mạng/);
  });

  it("opens the camera from the camera button", () => {
    render(<ScanReceipt kind="expense" onScanned={vi.fn()} />);
    const camera = screen.getByLabelText("Chụp ảnh hóa đơn");
    expect(camera).toHaveAttribute("capture", "environment");
    const click = vi.spyOn(camera, "click");
    fireEvent.click(screen.getByRole("button", { name: /Chụp hóa đơn/ }));
    expect(click).toHaveBeenCalled();
  });
});
