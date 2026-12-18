import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useSubmit } from "@/components/finance/use-submit";

function Form({ action }: { action: Parameters<typeof useSubmit>[0] }) {
  const { state, onSubmit } = useSubmit(action);
  return (
    <form onSubmit={onSubmit}>
      <input aria-label="Diễn giải" name="description" />
      <button type="submit">Lưu</button>
      <p role="alert">{state.message}</p>
    </form>
  );
}

function typeAndSave() {
  fireEvent.change(screen.getByLabelText("Diễn giải"), {
    target: { value: "Tiền phòng 101" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
}

afterEach(() => vi.restoreAllMocks());

describe("useSubmit without a network (NFR-09)", () => {
  it("keeps what was typed when the connection drops during a save", async () => {
    const action = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    render(<Form action={action} />);
    typeAndSave();
    expect(await screen.findByText(/không bị ghi trùng/)).toBeInTheDocument();
    expect(screen.getByLabelText("Diễn giải")).toHaveValue("Tiền phòng 101");
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("does not send a save while offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const action = vi.fn();
    render(<Form action={action} />);
    typeAndSave();
    expect(
      await screen.findByText(/mất mạng nên chưa lưu/),
    ).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });
});
