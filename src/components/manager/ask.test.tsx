import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ask, AskHost, askReason, askToLeave } from "./ask";

afterEach(() => vi.restoreAllMocks());

const DELETE = {
  title: "Xóa món A?",
  text: "Không lấy lại được.",
  yes: "Xóa món",
  destructive: true,
};
const REASON = {
  label: "Lý do",
  maxLength: 200,
  usual: ["Khách đổi ý", "Hết món"],
};

/** Asks as a button of a screen would, and keeps the answer. */
function asked<T>(question: () => Promise<T>) {
  const answer = vi.fn();
  act(() => void question().then(answer));
  return answer;
}

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const write = (value: string) =>
  fireEvent.change(screen.getByLabelText("Lý do"), { target: { value } });

describe("ask", () => {
  it("does it only on the button that says so", async () => {
    render(<AskHost />);
    const yes = asked(() => ask(DELETE));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("Xóa món A?");
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      "Không lấy lại được.",
    );
    press("Xóa món");
    await waitFor(() => expect(yes).toHaveBeenCalledWith(true));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("changes nothing on the way back, and starts there", async () => {
    render(<AskHost />);
    const back = asked(() => ask(DELETE));
    // Enter pressed too early must not delete.
    expect(screen.getByRole("button", { name: "Quay lại" })).toHaveFocus();
    press("Quay lại");
    await waitFor(() => expect(back).toHaveBeenCalledWith(false));

    const escaped = asked(() => ask(DELETE));
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });
    await waitFor(() => expect(escaped).toHaveBeenCalledWith(false));
  });

  it("answers no to a question that another one takes the place of", async () => {
    render(<AskHost />);
    const first = asked(() => ask(DELETE));
    const second = asked(() => askToLeave());
    await waitFor(() => expect(first).toHaveBeenCalledWith(false));
    expect(screen.getByRole("dialog")).toHaveAccessibleName(
      "Đóng mà không lưu?",
    );
    press("Bỏ, không lưu");
    await waitFor(() => expect(second).toHaveBeenCalledWith(true));
  });

  it("answers no when somebody goes back to another screen", async () => {
    render(<AskHost />);
    const answer = asked(() => ask(DELETE));
    fireEvent.popState(window);
    await waitFor(() => expect(answer).toHaveBeenCalledWith(false));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("answers no when its page goes away", async () => {
    const { unmount } = render(<AskHost />);
    const answer = asked(() => ask(DELETE));
    unmount();
    await waitFor(() => expect(answer).toHaveBeenCalledWith(false));
  });

  it("falls back on the browser's box where the page has no place for it", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    await expect(ask(DELETE)).resolves.toBe(true);
    expect(confirm).toHaveBeenCalledWith("Xóa món A? Không lấy lại được.");
  });
});

describe("askReason", () => {
  it("waits for a reason; a usual one is a single tap", async () => {
    render(<AskHost />);
    const answer = asked(() => askReason(DELETE, REASON));
    const button = screen.getByRole("button", { name: "Xóa món" });
    expect(button).toBeDisabled();
    write("   ");
    expect(button).toBeDisabled();
    press("Hết món");
    expect(screen.getByLabelText("Lý do")).toHaveValue("Hết món");
    fireEvent.click(button);
    await waitFor(() => expect(answer).toHaveBeenCalledWith("Hết món"));
  });

  it("takes what was typed and gives nothing on the way back", async () => {
    render(<AskHost />);
    const typed = asked(() => askReason(DELETE, REASON));
    write(" Khách về sớm ");
    fireEvent.submit(screen.getByLabelText("Lý do"));
    await waitFor(() => expect(typed).toHaveBeenCalledWith("Khách về sớm"));

    const back = asked(() => askReason(DELETE, REASON));
    press("Quay lại");
    await waitFor(() => expect(back).toHaveBeenCalledWith(null));
  });
});
