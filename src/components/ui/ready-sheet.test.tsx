import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";

import { ReadySheet } from "@/components/ui/ready-sheet";

function Page() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Menu</button>
      <ReadySheet
        open={open}
        onClose={() => setOpen(false)}
        title="Mọi màn hình"
      >
        <a href="#thu">Khoản thu</a>
      </ReadySheet>
    </>
  );
}

const shade = () =>
  document.querySelector('[data-slot="ready-sheet-shade"]') as HTMLElement;

describe("a sheet that is ready before it is opened (FR-M10)", () => {
  beforeEach(() => {
    render(<Page />);
    screen.getByText("Menu").focus();
  });
  const open = () => {
    fireEvent.click(screen.getByText("Menu"));
    return screen.getByRole("dialog", { name: "Mọi màn hình" });
  };

  it("is on the page from the start, but a dialog only while it is open", () => {
    const link = screen.getByText("Khoản thu");
    // LiveStatus asks the page for a dialog before it loads figures again.
    expect(screen.queryByRole("dialog")).toBeNull();
    const sheet = open();
    // The same nodes: opening builds nothing.
    expect(sheet).toContainElement(link);
    expect(sheet).toHaveAttribute("data-state", "open");
    expect(sheet).toHaveFocus();
  });

  it.each([
    [
      "Escape",
      () => fireEvent.keyDown(document.activeElement!, { key: "Escape" }),
    ],
    ["its button", () => fireEvent.click(screen.getByText("Đóng"))],
    ["a tap beside it", () => fireEvent.click(shade())],
  ])("closes with %s and gives the focus back", (_, close) => {
    open();
    close();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Menu")).toHaveFocus();
  });

  it("keeps the Tab key inside", () => {
    const sheet = open();
    const last = screen.getByText("Đóng").closest("button")!;
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(screen.getByText("Khoản thu")).toHaveFocus();
    fireEvent.keyDown(screen.getByText("Khoản thu"), {
      key: "Tab",
      shiftKey: true,
    });
    expect(last).toHaveFocus();
    expect(sheet).toContainElement(document.activeElement as HTMLElement);
  });
});
