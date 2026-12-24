import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

afterEach(cleanup);

/** A form in a sheet, with the cursor in a box that offers suggestions. */
function show(suggesting: boolean) {
  const onOpenChange = vi.fn();
  render(
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        <SheetTitle>Ghi khoản thu</SheetTitle>
        <input role="combobox" aria-expanded={suggesting} aria-controls="x" />
      </SheetContent>
    </Sheet>,
  );
  const box = screen.getByRole("combobox");
  box.focus();
  fireEvent.keyDown(box, { key: "Escape" });
  return onOpenChange;
}

it("keeps a half-filled form when Escape was meant for the suggestions", () => {
  expect(show(true)).not.toHaveBeenCalled();
});

it("closes with Escape otherwise", () => {
  expect(show(false)).toHaveBeenCalledWith(false);
});
